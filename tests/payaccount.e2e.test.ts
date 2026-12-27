// «Mi cuenta»: quién la cambia, quién la ve y la referencia de la transferencia.
import { describe, expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
const h = await import("../server/handlers.js"); const db = getFirestore();
const as = (uid: string, data: unknown = {}, extra: object = {}) => ({ auth: { uid, token: { firebase: { sign_in_provider: "google.com" }, ...extra } }, data } as never);
const account = { bank: "Banco", kind: "Ahorro", name: "Dueña", number: "12-3456", note: "" };
describe("mi cuenta", () => {
  it("solo el administrador la cambia y el número no queda en el registro", async () => {
    await expect(h.adminSetPayAccount(as("ana", account))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(h.adminSetPayAccount(as("jefa", { ...account, name: "" }, { admin: true }))).rejects.toMatchObject({ code: "invalid-argument" });
    await expect(h.adminSetPayAccount(as("jefa", { ...account, number: "<b>1234" }, { admin: true }))).rejects.toMatchObject({ code: "invalid-argument" });
    await h.adminSetPayAccount(as("jefa", account, { admin: true })); expect((await db.doc("config/payAccount").get()).data()).toMatchObject(account);
    const logs = await db.collection("auditLogs").where("action", "==", "pay_account_changed").get(); expect(logs.size).toBe(1); expect(JSON.stringify(logs.docs[0].data())).not.toContain("3456");
  });
  it("solo la ve quien tiene una solicitud pendiente, y puede poner su boleta", async () => {
    expect(await h.payInfo(as("ana"))).toEqual({ account: null }); await expect(h.payInfo(as("anon", {}, { firebase: { sign_in_provider: "anonymous" } }))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(h.setPayReference(as("ana", { reference: "B1" }))).rejects.toMatchObject({ code: "not-found" });
    const ref = await db.collection("manualPaymentRequests").add({ uid: "ana", requestedPlan: "pro", amountQ: 40, status: "pending", paymentReference: "" });
    expect(await h.payInfo(as("ana"))).toMatchObject({ account, amountQ: 40, code: `MON-${ref.id.slice(0, 6).toUpperCase()}` }); expect(await h.payInfo(as("beto"))).toEqual({ account: null });
    await h.setPayReference(as("ana", { reference: "B-77" })); expect((await ref.get()).data()).toMatchObject({ paymentReference: "B-77", status: "pending" });
    await ref.update({ status: "confirmed" }); expect(await h.payInfo(as("ana"))).toEqual({ account: null });
  });
});
