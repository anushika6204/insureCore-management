import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "./app";

describe("InsureCore API", () => {
  it("reports health without authentication", async () => {
    const response = await request(createApp()).get("/health");
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
  });

  it("rejects unauthenticated protected resources", async () => {
    const response = await request(createApp()).get("/api/v1/products");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("rejects malformed login input", async () => {
    const response = await request(createApp()).post("/api/v1/auth/login").send({ email: "not-an-email", password: "x" });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});
