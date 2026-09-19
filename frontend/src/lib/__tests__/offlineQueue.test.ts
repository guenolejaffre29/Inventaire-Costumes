import { beforeEach, describe, expect, it } from "vitest";
import { enqueue, getQueue, removeFromQueue } from "../offlineQueue";

describe("offlineQueue", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("commence vide", () => {
    expect(getQueue()).toEqual([]);
  });

  it("ajoute une action avec un id et une date générés", () => {
    const action = enqueue({ type: "adjust-quantity", itemId: "item-1", itemName: "Gilet", delta: 1 });

    expect(action.id).toBeTruthy();
    expect(action.createdAt).toBeTruthy();
    expect(getQueue()).toHaveLength(1);
    expect(getQueue()[0]).toMatchObject({ type: "adjust-quantity", itemId: "item-1", delta: 1 });
  });

  it("conserve l'ordre d'ajout pour plusieurs actions", () => {
    enqueue({ type: "adjust-quantity", itemId: "item-1", itemName: "Gilet", delta: 1 });
    enqueue({ type: "lend", itemId: "item-2", itemName: "Robe", personId: "p-1", borrowerName: "Camille" });

    const queue = getQueue();
    expect(queue).toHaveLength(2);
    expect(queue[0]!.type).toBe("adjust-quantity");
    expect(queue[1]!.type).toBe("lend");
  });

  it("retire uniquement l'action ciblée", () => {
    const first = enqueue({ type: "adjust-quantity", itemId: "item-1", itemName: "Gilet", delta: 1 });
    const second = enqueue({ type: "return", itemId: "item-2", itemName: "Robe", loanId: "loan-1", borrowerName: "Camille" });

    removeFromQueue(first.id);

    const queue = getQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0]!.id).toBe(second.id);
  });

  it("persiste dans localStorage entre deux lectures", () => {
    enqueue({ type: "return", itemId: "item-3", itemName: "Chapeau", loanId: "loan-2", borrowerName: "Camille" });
    expect(localStorage.getItem("offline-action-queue-v1")).toContain("item-3");
  });
});
