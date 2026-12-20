import { acceptedFriends } from "../repositories/friends";
export function listAcceptedFriends(userId: string) {
  return acceptedFriends(userId);
}
