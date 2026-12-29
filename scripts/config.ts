import { resolve } from "node:path";

export const PACKAGE_ROOT = resolve(import.meta.dirname, "..");
export const REPO_ROOT = resolve(PACKAGE_ROOT, "../..");
export const DOCS_URL = "https://docs.mutualzz.com";

export const HIDDEN_FIELDS: Record<string, string[]> = {
  APIUser: [
    "ageVerifiedAt",
    "lastSeenAt",
    "uploadQuota",
    "discordId",
    "presence",
    "viewerCanDm",
  ],
};

export const REPLACED_TYPES: Record<string, string> = {
  APIPrivateUser: "APIUser",
};

export const RESPONSES: Record<string, string> = {
  "GET /@me": "APIUser",
  "PATCH /@me": "APIUser",
  "GET /@me/profile": "APIUserProfile",
  "PUT /spaces/:id/members/:id/ban": "APISpaceBan",
  "GET /spaces/:id/bans": "APISpaceBan[]",
  "GET /spaces/:id/bans/:id": "APISpaceBan",
  "PUT /spaces/:id/members/:id/roles/:id": "APIRole",
  "POST /channels/:id/messages": "APIMessage",
  "GET /channels/:id/messages/:id/reactions": "APIUser[]",
  "POST /interactions/:token/replies": "APIMessage | { deferred: boolean }",
};

export const DOCUMENTED_FIELDS_ONLY = ["validateProfileUpdate"];

export const GATEWAY_BODIES: Record<string, string> = {
  GatewayIdentifyData: "gatewayIdentifyPayload",
  GatewayResumeData: "gatewayResumePayload",
  GatewayRequestSpaceMembersData: "gatewayRequestSpaceMembersPayload",
  GatewayTypingStartData: "gatewayTypingStartPayload",
};

export const SERVER_OPCODES = [
  "Dispatch",
  "Reconnect",
  "InvalidSession",
  "Hello",
  "HeartbeatAck",
];
