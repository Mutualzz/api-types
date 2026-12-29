import type {
  APIApplicationBot,
  APIChannel,
  APIForum,
  APIInteraction,
  APIMemberRole,
  APIMessage,
  APIMessageReactionEvent,
  APIMessageReactionRemoveAllEvent,
  APIMessageReactionRemoveEmojiEvent,
  APIMessageReactionRemoveEvent,
  APIRole,
  APISpace,
  APISpaceMember,
  GatewayBotReadyPayload,
  GatewayThreadMembersUpdatePayload,
  Snowflake,
} from "./generated/payloads";
import type {
  GatewayDispatchEvents,
  GatewayIdentifyData,
  GatewayOpcodes,
  GatewayRequestSpaceMembersData,
  GatewayResumeData,
  GatewayTypingStartData,
} from "./generated/gateway";

export interface GatewayHelloData {
  heartbeatInterval: number;
}

export interface GatewayPresenceActivity {
  type: "custom" | "playing" | "listening";
  name?: string;
  state?: string;
}

export interface GatewayPresenceUpdateData {
  status: "online" | "idle" | "dnd" | "invisible";
  activities?: GatewayPresenceActivity[];
}

export type GatewaySpaceMembersChunkData =
  | {
      nonce: string;
      ok: true;
      spaceId?: Snowflake;
      members: APISpaceMember[];
      notFound?: Snowflake[];
    }
  | { nonce: string; ok: false; message: string };

export interface GatewayDispatchDataMap {
  READY: GatewayBotReadyPayload;
  RESUME: unknown;
  APPLICATION_BOT_UPDATE: APIApplicationBot;
  INTERACTION_CREATE: APIInteraction;
  SPACE_CREATE: APISpace;
  SPACE_UPDATE: APISpace;
  SPACE_DELETE: Pick<APISpace, "id"> & { reason?: string };
  SPACE_MEMBER_ADD: APISpaceMember;
  SPACE_MEMBER_UPDATE: APISpaceMember;
  SPACE_MEMBER_REMOVE: Pick<APISpaceMember, "spaceId" | "userId"> & {
    reason?: string | null;
  };
  SPACE_MEMBER_ROLE_ADD: Pick<APIMemberRole, "spaceId" | "userId" | "roleId">;
  SPACE_MEMBER_ROLE_ADD_BULK: Pick<APIMemberRole, "spaceId" | "roleId"> & {
    userIds: Snowflake[];
  };
  SPACE_MEMBER_ROLE_REMOVE: Pick<
    APIMemberRole,
    "spaceId" | "userId" | "roleId"
  >;
  SPACE_MEMBERS_CHUNK: GatewaySpaceMembersChunkData;
  CHANNEL_CREATE: APIChannel;
  CHANNEL_UPDATE: APIChannel;
  CHANNEL_UPDATE_BULK: APIChannel[];
  CHANNEL_DELETE: Pick<APIChannel, "id" | "spaceId">;
  CHANNEL_DELETE_BULK: Pick<APIChannel, "id" | "spaceId">[];
  THREAD_CREATE: APIChannel;
  THREAD_UPDATE: APIChannel;
  THREAD_DELETE: Pick<APIChannel, "id" | "spaceId" | "parentId" | "type">;
  THREAD_MEMBERS_UPDATE: GatewayThreadMembersUpdatePayload;
  FORUM_UPDATE: APIForum;
  MESSAGE_CREATE: APIMessage;
  MESSAGE_UPDATE: APIMessage;
  MESSAGE_DELETE: Pick<APIMessage, "id" | "channelId">;
  MESSAGE_DELETE_BULK: Pick<APIMessage, "id" | "channelId">[];
  MESSAGE_REACTION_ADD: APIMessageReactionEvent;
  MESSAGE_REACTION_REMOVE: APIMessageReactionRemoveEvent;
  MESSAGE_REACTION_REMOVE_ALL: APIMessageReactionRemoveAllEvent;
  MESSAGE_REACTION_REMOVE_EMOJI: APIMessageReactionRemoveEmojiEvent;
  ROLE_CREATE: APIRole;
  ROLE_UPDATE: APIRole;
  ROLE_DELETE: Pick<APIRole, "id" | "spaceId">;
}

export type GatewayDispatchEvent =
  (typeof GatewayDispatchEvents)[keyof typeof GatewayDispatchEvents];

export type GatewayDispatchPayload = {
  [Event in GatewayDispatchEvent]: {
    op: typeof GatewayOpcodes.Dispatch;
    t: Event;
    s: number;
    d: GatewayDispatchDataMap[Event];
  };
}[GatewayDispatchEvent];

interface GatewayPayload<Opcode extends keyof typeof GatewayOpcodes, Data> {
  op: (typeof GatewayOpcodes)[Opcode];
  d: Data;
}

export type GatewayReceivePayload =
  | GatewayDispatchPayload
  | GatewayPayload<"Hello", GatewayHelloData>
  | { op: typeof GatewayOpcodes.HeartbeatAck }
  | { op: typeof GatewayOpcodes.Reconnect }
  | { op: typeof GatewayOpcodes.InvalidSession };

export type GatewaySendPayload =
  | { op: typeof GatewayOpcodes.Heartbeat }
  | GatewayPayload<"Identify", GatewayIdentifyData>
  | GatewayPayload<"Resume", GatewayResumeData>
  | GatewayPayload<"PresenceUpdate", GatewayPresenceUpdateData>
  | GatewayPayload<"RequestSpaceMembers", GatewayRequestSpaceMembersData>
  | GatewayPayload<"TypingStart", GatewayTypingStartData>;
