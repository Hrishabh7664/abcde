import type { Room } from "@guild/shared/src/gaming";
export class RoomManager {
  readonly rooms = new Map<string, Room>();
  private sockets = new Map<string, Map<string, Set<string>>>();
  private pending = new Map<string, Promise<unknown>>();
  async serialize<T>(id: string, work: () => Promise<T>) {
    const prior = this.pending.get(id) ?? Promise.resolve();
    const next = prior.catch(() => {}).then(work);
    this.pending.set(id, next);
    try {
      return await next;
    } finally {
      if (this.pending.get(id) === next) this.pending.delete(id);
    }
  }
  attach(roomId: string, userId: string, socketId: string) {
    let users = this.sockets.get(roomId);
    if (!users) {
      users = new Map();
      this.sockets.set(roomId, users);
    }
    let ids = users.get(userId);
    if (!ids) {
      ids = new Set();
      users.set(userId, ids);
    }
    ids.add(socketId);
  }
  detach(roomId: string, userId: string, socketId: string) {
    const users = this.sockets.get(roomId),
      ids = users?.get(userId);
    ids?.delete(socketId);
    if (!ids?.size) users?.delete(userId);
    if (!users?.size) this.sockets.delete(roomId);
  }
  connected(roomId: string, userId: string) {
    return !!this.sockets.get(roomId)?.get(userId)?.size;
  }
  has(roomId: string, userId: string, socketId: string) {
    return !!this.sockets.get(roomId)?.get(userId)?.has(socketId);
  }
}
