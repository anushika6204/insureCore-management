import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool, initializeDatabase } from "./db";
import { signAccessToken, verifyAccessToken } from "./auth";
import type { Role } from "./types";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: "1mb" }));
  app.use(pinoHttp({
    genReqId: (req) => (req.headers["x-request-id"] as string) || crypto.randomUUID(),
  }));
  app.use((req, _res, next) => {
    req.requestId = (req.headers["x-request-id"] as string) || crypto.randomUUID();
    next();
  });

  app.get("/health", (_req, res) => res.json({ status: "ok", service: "insurecore-api" }));
  app.get("/ready", async (_req, res) => {
    try { await pool.query("SELECT 1"); res.json({ status: "ready" }); }
    catch { res.status(503).json({ error: { code: "NOT_READY", message: "Database unavailable" } }); }
  });

  app.post("/api/v1/auth/login", async (req, res, next) => {
    try {
      const input = z.object({ email: z.string().email(), password: z.string().min(8) }).parse(req.body);
      const result = await pool.query("SELECT id, password_hash, role, active FROM users WHERE email = $1", [input.email]);
      const user = result.rows[0];
      if (!user || !user.active || !(await bcrypt.compare(input.password, user.password_hash))) {
        return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" } });
      }
      res.json({ data: { accessToken: signAccessToken({ id: user.id, role: user.role }), user: { id: user.id, role: user.role, email: input.email } } });
    } catch (error) { next(error); }
  });

  app.use("/api/v1", (req, res, next) => {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
    if (!token) return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication required" } });
    try { req.user = verifyAccessToken(token); next(); }
    catch { res.status(401).json({ error: { code: "INVALID_TOKEN", message: "Invalid or expired token" } }); }
  });

  function allow(...roles: Role[]) {
    return (req: Request, res: Response, next: NextFunction) => {
      if (!req.user || !roles.includes(req.user.role)) {
        return res.status(403).json({ error: { code: "FORBIDDEN", message: "Insufficient permission" } });
      }
      next();
    };
  }

  app.get("/api/v1/products", async (_req, res, next) => {
    try {
      const result = await pool.query("SELECT * FROM products WHERE active = true ORDER BY name");
      res.json({ data: result.rows, meta: { page: 1, limit: result.rowCount, total: result.rowCount } });
    } catch (error) { next(error); }
  });

  app.post("/api/v1/quotes", allow("POLICYHOLDER", "AGENT"), async (req, res, next) => {
    try {
      const input = z.object({
        productId: z.string().uuid(),
        applicantId: z.string().uuid().optional(),
        age: z.number().int().min(18).max(100),
        coverage: z.number().positive(),
      }).parse(req.body);
      const applicantId = input.applicantId || req.user!.id;
      if (req.user!.role === "POLICYHOLDER" && applicantId !== req.user!.id) {
        return res.status(403).json({ error: { code: "FORBIDDEN", message: "Cannot quote for another applicant" } });
      }
      const product = await pool.query("SELECT * FROM products WHERE id=$1 AND active=true", [input.productId]);
      if (!product.rows[0]) return res.status(404).json({ error: { code: "PRODUCT_NOT_FOUND", message: "Product not found" } });
      const premium = (Number(product.rows[0].base_premium) + input.coverage * 0.003 + (input.age > 60 ? 25 : 0)).toFixed(2);
      const quote = await pool.query(
        "INSERT INTO quotes(product_id, applicant_id, premium, payload, rules_version, status) VALUES($1,$2,$3,$4,$5,'SUBMITTED') RETURNING *",
        [input.productId, applicantId, premium, input, "premium-v1"],
      );
      res.status(201).json({ data: quote.rows[0] });
    } catch (error) { next(error); }
  });

  app.post("/api/v1/policies", allow("AGENT", "UNDERWRITER", "ADMINISTRATOR"), async (req, res, next) => {
    const client = await pool.connect();
    try {
      const input = z.object({
        quoteId: z.string().uuid(),
        effectiveAt: z.string().datetime(),
        expiresAt: z.string().datetime(),
      }).parse(req.body);
      await client.query("BEGIN");
      const quote = await client.query("SELECT * FROM quotes WHERE id=$1 FOR UPDATE", [input.quoteId]);
      if (!quote.rows[0]) { await client.query("ROLLBACK"); return res.status(404).json({ error: { code: "QUOTE_NOT_FOUND", message: "Quote not found" } }); }
      if (new Date(input.expiresAt) <= new Date(input.effectiveAt)) { await client.query("ROLLBACK"); return res.status(422).json({ error: { code: "INVALID_DATES", message: "Expiry must follow effective date" } }); }
      const product = await client.query("SELECT * FROM products WHERE id=$1", [quote.rows[0].product_id]);
      const policyNumber = `POL-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
      const policy = await client.query(
        "INSERT INTO policies(policy_number,product_id,holder_id,status,effective_at,expires_at,premium,deductible,coverage_limit) VALUES($1,$2,$3,'ACTIVE',$4,$5,$6,$7,$8) RETURNING *",
        [policyNumber, product.rows[0].id, quote.rows[0].applicant_id, input.effectiveAt, input.expiresAt, quote.rows[0].premium, product.rows[0].deductible, product.rows[0].coverage_limit],
      );
      await client.query("UPDATE quotes SET status='APPROVED' WHERE id=$1", [input.quoteId]);
      await client.query("INSERT INTO audit_events(actor_id,entity_type,entity_id,action,before_state,after_state,request_id) VALUES($1,'policy',$2,'ISSUE',$3,$4,$5)",
        [req.user!.id, policy.rows[0].id, { status: "DRAFT" }, policy.rows[0], req.requestId]);
      await client.query("COMMIT");
      res.status(201).json({ data: policy.rows[0] });
    } catch (error) { await client.query("ROLLBACK").catch(() => undefined); next(error); }
    finally { client.release(); }
  });

  app.get("/api/v1/policies", async (req, res, next) => {
    try {
      const sql = req.user!.role === "POLICYHOLDER"
        ? "SELECT * FROM policies WHERE holder_id=$1 ORDER BY created_at DESC"
        : "SELECT * FROM policies ORDER BY created_at DESC";
      const result = await pool.query(sql, req.user!.role === "POLICYHOLDER" ? [req.user!.id] : []);
      res.json({ data: result.rows, meta: { page: 1, limit: 50, total: result.rowCount } });
    } catch (error) { next(error); }
  });

  app.post("/api/v1/claims", allow("POLICYHOLDER", "AGENT"), async (req, res, next) => {
    const client = await pool.connect();
    try {
      const input = z.object({
        policyId: z.string().uuid(),
        incidentAt: z.string().datetime(),
        description: z.string().trim().min(10).max(3000),
        requestedAmount: z.number().positive(),
        idempotencyKey: z.string().trim().min(8).max(100),
      }).parse(req.body);
      await client.query("BEGIN");
      const policy = await client.query("SELECT * FROM policies WHERE id=$1 FOR UPDATE", [input.policyId]);
      if (!policy.rows[0]) { await client.query("ROLLBACK"); return res.status(404).json({ error: { code: "POLICY_NOT_FOUND", message: "Policy not found" } }); }
      if (req.user!.role === "POLICYHOLDER" && policy.rows[0].holder_id !== req.user!.id) { await client.query("ROLLBACK"); return res.status(403).json({ error: { code: "FORBIDDEN", message: "Policy not owned by user" } }); }
      const incident = new Date(input.incidentAt);
      if (incident < new Date(policy.rows[0].effective_at) || incident > new Date(policy.rows[0].expires_at)) { await client.query("ROLLBACK"); return res.status(422).json({ error: { code: "OUTSIDE_COVERAGE_PERIOD", message: "Incident is outside policy coverage dates" } }); }
      if (Number(input.requestedAmount) > Number(policy.rows[0].coverage_limit)) { await client.query("ROLLBACK"); return res.status(422).json({ error: { code: "EXCEEDS_COVERAGE", message: "Requested amount exceeds coverage limit" } }); }
      const existing = await client.query("SELECT * FROM claims WHERE policy_id=$1 AND idempotency_key=$2", [input.policyId, input.idempotencyKey]);
      if (existing.rows[0]) { await client.query("COMMIT"); return res.status(200).json({ data: existing.rows[0], meta: { idempotent: true } }); }
      const claimNumber = `CLM-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
      const claim = await client.query(
        "INSERT INTO claims(claim_number,policy_id,claimant_id,status,incident_at,description,requested_amount,idempotency_key) VALUES($1,$2,$3,'SUBMITTED',$4,$5,$6,$7) RETURNING *",
        [claimNumber, input.policyId, req.user!.id, input.incidentAt, input.description, input.requestedAmount, input.idempotencyKey],
      );
      await client.query("INSERT INTO audit_events(actor_id,entity_type,entity_id,action,after_state,request_id) VALUES($1,'claim',$2,'SUBMIT',$3,$4)",
        [req.user!.id, claim.rows[0].id, claim.rows[0], req.requestId]);
      await client.query("COMMIT");
      res.status(201).json({ data: claim.rows[0] });
    } catch (error) { await client.query("ROLLBACK").catch(() => undefined); next(error); }
    finally { client.release(); }
  });

  app.get("/api/v1/claims", async (req, res, next) => {
    try {
      let sql = "SELECT * FROM claims";
      const params: string[] = [];
      if (req.user!.role === "POLICYHOLDER") { sql += " WHERE claimant_id=$1"; params.push(req.user!.id); }
      sql += " ORDER BY created_at DESC";
      const result = await pool.query(sql, params);
      res.json({ data: result.rows, meta: { page: 1, limit: 50, total: result.rowCount } });
    } catch (error) { next(error); }
  });

  app.patch("/api/v1/claims/:id/status", allow("CLAIMS_OFFICER", "UNDERWRITER", "ADMINISTRATOR"), async (req, res, next) => {
    const client = await pool.connect();
    try {
      const input = z.object({
        status: z.enum(["IN_REVIEW", "APPROVED", "REJECTED", "APPEAL", "SETTLED", "CLOSED"]),
        approvedAmount: z.number().positive().optional(),
        rejectionReason: z.string().max(1000).optional(),
      }).parse(req.body);
      await client.query("BEGIN");
      const claim = await client.query("SELECT * FROM claims WHERE id=$1 FOR UPDATE", [req.params.id]);
      if (!claim.rows[0]) { await client.query("ROLLBACK"); return res.status(404).json({ error: { code: "CLAIM_NOT_FOUND", message: "Claim not found" } }); }
      const transitions: Record<string, string[]> = {
        SUBMITTED: ["IN_REVIEW", "REJECTED"],
        IN_REVIEW: ["APPROVED", "REJECTED", "APPEAL"],
        APPROVED: ["SETTLED", "CLOSED"],
        REJECTED: ["APPEAL", "CLOSED"],
        APPEAL: ["APPROVED", "REJECTED", "CLOSED"],
        SETTLED: ["CLOSED"],
        CLOSED: [],
      };
      if (!transitions[claim.rows[0].status].includes(input.status)) { await client.query("ROLLBACK"); return res.status(409).json({ error: { code: "INVALID_TRANSITION", message: `Cannot move claim from ${claim.rows[0].status} to ${input.status}` } }); }
      if (input.status === "APPROVED") {
        if (claim.rows[0].status === "APPROVED") { await client.query("ROLLBACK"); return res.status(409).json({ error: { code: "ALREADY_APPROVED", message: "Claim is already approved" } }); }
        if (!input.approvedAmount) { await client.query("ROLLBACK"); return res.status(422).json({ error: { code: "AMOUNT_REQUIRED", message: "Approved amount is required" } }); }
      }
      const updated = await client.query(
        "UPDATE claims SET status=$1, approved_amount=COALESCE($2,approved_amount), rejection_reason=$3, version=version+1 WHERE id=$4 RETURNING *",
        [input.status, input.approvedAmount ?? null, input.rejectionReason ?? null, req.params.id],
      );
      await client.query("INSERT INTO audit_events(actor_id,entity_type,entity_id,action,before_state,after_state,request_id) VALUES($1,'claim',$2,'STATUS_CHANGE',$3,$4,$5)",
        [req.user!.id, req.params.id, claim.rows[0], updated.rows[0], req.requestId]);
      await client.query("COMMIT");
      res.json({ data: updated.rows[0] });
    } catch (error) { await client.query("ROLLBACK").catch(() => undefined); next(error); }
    finally { client.release(); }
  });

  app.post("/api/v1/settlements", allow("FINANCE_OFFICER", "ADMINISTRATOR"), async (req, res, next) => {
    const client = await pool.connect();
    try {
      const input = z.object({ claimId: z.string().uuid(), idempotencyKey: z.string().min(8).max(100) }).parse(req.body);
      await client.query("BEGIN");
      const existing = await client.query("SELECT * FROM settlements WHERE idempotency_key=$1 FOR UPDATE", [input.idempotencyKey]);
      if (existing.rows[0]) { await client.query("COMMIT"); return res.status(200).json({ data: existing.rows[0], meta: { idempotent: true } }); }
      const claim = await client.query("SELECT * FROM claims WHERE id=$1 FOR UPDATE", [input.claimId]);
      if (!claim.rows[0]) { await client.query("ROLLBACK"); return res.status(404).json({ error: { code: "CLAIM_NOT_FOUND", message: "Claim not found" } }); }
      if (claim.rows[0].status !== "APPROVED" || !claim.rows[0].approved_amount) { await client.query("ROLLBACK"); return res.status(409).json({ error: { code: "NOT_APPROVED", message: "Only approved claims can be settled" } }); }
      const settlement = await client.query(
        "INSERT INTO settlements(claim_id,amount,status,idempotency_key,payment_reference) VALUES($1,$2,'PAID',$3,$4) RETURNING *",
        [input.claimId, claim.rows[0].approved_amount, input.idempotencyKey, `SIM-${crypto.randomBytes(4).toString("hex").toUpperCase()}`],
      );
      await client.query("UPDATE claims SET status='SETTLED',version=version+1 WHERE id=$1", [input.claimId]);
      await client.query("INSERT INTO audit_events(actor_id,entity_type,entity_id,action,after_state,request_id) VALUES($1,'settlement',$2,'PAY',$3,$4)",
        [req.user!.id, settlement.rows[0].id, settlement.rows[0], req.requestId]);
      await client.query("COMMIT");
      res.status(201).json({ data: settlement.rows[0] });
    } catch (error) { await client.query("ROLLBACK").catch(() => undefined); next(error); }
    finally { client.release(); }
  });

  app.get("/api/v1/audit", allow("ADMINISTRATOR", "CLAIMS_OFFICER", "UNDERWRITER"), async (_req, res, next) => {
    try {
      const result = await pool.query("SELECT * FROM audit_events ORDER BY created_at DESC LIMIT 200");
      res.json({ data: result.rows });
    } catch (error) { next(error); }
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof z.ZodError) return res.status(422).json({ error: { code: "VALIDATION_ERROR", message: "Request validation failed", details: error.flatten() } });
    const code = (error as { code?: string }).code;
    if (code === "23505") return res.status(409).json({ error: { code: "CONFLICT", message: "Duplicate request" } });
    res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred" } });
  });

  return app;
}
