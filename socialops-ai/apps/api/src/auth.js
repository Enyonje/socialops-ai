import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const PUBLIC = /^\/api\/v1\/(health|ready|contact|auth\/|public\/|billing\/webhook|integrations\/linkedin\/callback|governance\/)/;
const MODELS = { accounts: "socialAccount", publications: "publication", interactions: "socialInteraction", competitors: "competitorProfile", automations: "automationRule", content: "contentItem", approvals: "approval" };

const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
  return s;
};
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const sign = (v) => createHmac("sha256", secret()).update(v).digest("base64url");
export const issueToken = (userId) => { const p = `${userId}.${Date.now() + 7 * 864e5}`; return `${p}.${sign(p)}`; };
const readToken = (t) => {
  const [id, exp, sig = ""] = t.split(".");
  return Buffer.byteLength(sig) === 43 && same(sig, sign(`${id}.${exp}`)) && Number(exp) > Date.now() ? id : null;
};
const digest = (v) => createHash("sha256").update(v).digest("hex");
const hash = (pw, salt = randomBytes(16).toString("hex")) => `${salt}:${scryptSync(pw, salt, 64).toString("hex")}`;

export function registerAuth(app, db) {
  secret(); // refuse to start without it

  app.addHook("preHandler", async (req, rep) => {
    const url = req.routeOptions.url;
    if (!url?.startsWith("/api/v1/") || PUBLIC.test(url)) return;
    const id = readToken((req.headers.authorization || "").replace(/^Bearer /, ""));
    const user = id && (await db.user.findUnique({ where: { id } }));
    if (url === "/api/v1/billing/checkout") {
      // Visitors may buy without an account, but can never name someone else's organization.
      if (req.body) req.body.organizationId = user?.organizationId;
      return;
    }
    if (!user) return rep.code(401).send({ error: "Sign in required" });
    req.user = user;
    if (url === "/api/v1/bootstrap") return rep.code(403).send({ error: "Use sign up to create a workspace" });

    const deny = () => rep.code(404).send({ error: "Not found" });
    const owns = (wid) => db.workspace.findFirst({ where: { id: wid, organizationId: user.organizationId } });
    const { wid, id: rid } = req.params;
    if (wid && !(await owns(wid))) return deny();
    if (rid) {
      const model = MODELS[url.split("/:id")[0].split("/").pop()];
      const row = model && (await db[model].findUnique({ where: { id: rid } }));
      if (!row || (wid && row.workspaceId !== wid) || !(await owns(row.workspaceId))) return deny();
    }
  });

  const limited = { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } };
  const creds = z.object({ email: z.string().email().toLowerCase(), password: z.string().min(12).max(200) });
  const session = async (user) => {
    const workspace = await db.workspace.findFirst({ where: { organizationId: user.organizationId }, orderBy: { createdAt: "asc" } });
    return { token: issueToken(user.id), organizationId: user.organizationId, workspace };
  };

  const openSignup = () => process.env.SIGNUP_OPEN === "true";
  app.get("/api/v1/auth/config", async () => ({ openSignup: openSignup() }));

  app.post("/api/v1/auth/signup", limited, async (req, rep) => {
    const x = creds.extend({ code: z.string().default(""), workspaceName: z.string().max(80).default("") }).parse(req.body);
    const code = process.env.SIGNUP_CODE;
    const invite = x.code ? await db.invite.findUnique({ where: { hash: digest(x.code) } }) : null;
    if (invite && (invite.usedAt || invite.expiresAt < new Date() || invite.email !== x.email)) return rep.code(403).send({ error: "This invite is used, expired or for another email" });
    if (!invite && !openSignup() && (!code || !same(sign(x.code), sign(code)))) return rep.code(403).send({ error: "Invalid invite code" });
    if (await db.user.findUnique({ where: { email: x.email } })) return rep.code(409).send({ error: "Account already exists" });
    if (!invite?.organizationId && x.workspaceName.length < 2) return rep.code(400).send({ error: "Enter a workspace name" });
    const user = await db.$transaction(async (tx) => {
      if (invite) {
        // Claim atomically so one link can never create two accounts.
        const claim = await tx.invite.updateMany({ where: { id: invite.id, usedAt: null }, data: { usedAt: new Date() } });
        if (claim.count !== 1) throw Object.assign(new Error("Invite already used"), { statusCode: 409 });
        if (invite.organizationId) return tx.user.create({ data: { email: x.email, passwordHash: hash(x.password), organizationId: invite.organizationId } });
      }
      const org = await tx.organization.create({ data: { name: x.workspaceName, workspaces: { create: { name: x.workspaceName } } } });
      return tx.user.create({ data: { email: x.email, passwordHash: hash(x.password), organizationId: org.id } });
    });
    return rep.code(201).send(await session(user));
  });

  // Owners (first user of an organization) invite teammates; ADMIN_EMAILS can also invite new customers.
  const roles = async (user) => ({
    owner: (await db.user.findFirst({ where: { organizationId: user.organizationId }, orderBy: { createdAt: "asc" } }))?.id === user.id,
    admin: (process.env.ADMIN_EMAILS || "").toLowerCase().split(",").map((e) => e.trim()).includes(user.email),
  });

  app.get("/api/v1/invites", async (req) => ({
    ...(await roles(req.user)),
    pending: await db.invite.findMany({ where: { createdById: req.user.id, usedAt: null, expiresAt: { gt: new Date() } }, select: { id: true, email: true, organizationId: true } }),
  }));
  app.post("/api/v1/invites", limited, async (req, rep) => {
    const x = z.object({ email: creds.shape.email, team: z.boolean() }).parse(req.body);
    const r = await roles(req.user);
    if (x.team ? !r.owner : !r.admin) return rep.code(403).send({ error: "You cannot send this invite" });
    const token = randomBytes(24).toString("base64url");
    await db.invite.create({ data: { hash: digest(token), email: x.email, organizationId: x.team ? req.user.organizationId : null, createdById: req.user.id, expiresAt: new Date(Date.now() + 7 * 864e5) } });
    return rep.code(201).send({ token });
  });
  app.delete("/api/v1/invites/:inviteId", async (req) => db.invite.deleteMany({ where: { id: req.params.inviteId, createdById: req.user.id, usedAt: null } }));

  app.post("/api/v1/auth/login", limited, async (req, rep) => {
    const x = creds.parse(req.body);
    const user = await db.user.findUnique({ where: { email: x.email } });
    const [salt, stored] = (user?.passwordHash || "none:").split(":");
    if (!same(hash(x.password, salt).split(":")[1], stored) || !user) return rep.code(401).send({ error: "Wrong email or password" });
    return session(user);
  });
}
