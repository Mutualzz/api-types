# @mutualzz/api-types

TypeScript types for the [Mutualzz bot API](https://docs.mutualzz.com): commands, messages, components, gateway events, permissions and every route a bot can use.

```sh
npm install @mutualzz/api-types
```

## Use it

The import has the API version in it:

```ts
import {
  APIBaseURL,
  type RESTPostAPIChannelMessagesJSONBody,
  type RESTPostAPIChannelMessagesResult,
  Routes,
} from "@mutualzz/api-types/v1";

const sendMessage = async (
  channelId: string,
  body: RESTPostAPIChannelMessagesJSONBody,
) => {
  const response = await fetch(APIBaseURL + Routes.channelMessages(channelId), {
    method: "POST",
    headers: {
      authorization: `Bot ${process.env.BOT_TOKEN}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  return (await response.json()) as RESTPostAPIChannelMessagesResult;
};
```

Check the event name of a gateway message, and TypeScript knows what is in `d`:

```ts
import {
  GatewayDispatchEvents,
  GatewayOpcodes,
  type GatewayReceivePayload,
} from "@mutualzz/api-types/v1";

const handle = (payload: GatewayReceivePayload) => {
  if (payload.op !== GatewayOpcodes.Dispatch) return;
  if (payload.t === GatewayDispatchEvents.MessageCreate)
    console.log(payload.d.content);
};
```

## Names

| Name                       | What it is                                          |
| -------------------------- | --------------------------------------------------- |
| `API…`                     | Something you get from the API or the gateway       |
| `Gateway…`                 | Only used on the gateway                            |
| `REST<Method>API…JSONBody` | What you send to a route                            |
| `REST<Method>API…Query`    | The part after the `?` of a route                   |
| `REST<Method>API…Result`   | What a route answers. `undefined` if it has no body |
| `…Input`                   | One command, option, component or field you send    |

Permissions and flags are text in the API because they can be too big for a normal number. Turn them into a `BigInt` before you compare them with `PermissionFlags`.

## Work on this package

`src/generated` is written by a script. It reads the routes and events bots can use from the server, the bodies from `@mutualzz/validators`, the rest from `@mutualzz/types`, and the descriptions from the docs.

```sh
pnpm -C packages/api-types generate
pnpm -C packages/api-types check
pnpm -C packages/api-types test
```

Run `generate` after you change something bots can see. `check` fails if you forgot. Only `src/gateway.ts` is written by hand.
