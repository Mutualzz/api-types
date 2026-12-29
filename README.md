# @mutualzz/api-types

TypeScript types for the [Mutualzz bot API](https://docs.mutualzz.com): commands, messages, components, gateway events, permissions and every route a bot can use.

```sh
npm install @mutualzz/api-types
```

For other languages there are smaller packages with the names, numbers and routes, but without types: [Rust](rust), [C#](csharp) and [C++](cpp).

## Usage

```ts
import {
  APIBaseURL,
  type RESTPostAPIChannelMessagesJSONBody,
  type RESTPostAPIChannelMessagesResult,
  Routes,
} from "@mutualzz/api-types";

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

Once you check the name of a gateway event, TypeScript knows the type of `d`:

```ts
import {
  GatewayDispatchEvents,
  GatewayOpcodes,
  type GatewayReceivePayload,
} from "@mutualzz/api-types";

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

The API sends permissions and flags as text, since they can be too big for a normal number. Convert them with `BigInt` before you compare them with `PermissionFlags`.

## Development

A script writes `src/generated` and the files for Rust, C# and C++. All of them get their version from `package.json`. It reads the routes and events bots can use from the server, the bodies from `@mutualzz/validators`, the rest from `@mutualzz/types`, and the descriptions from the docs.

```sh
pnpm -C packages/api-types generate
pnpm -C packages/api-types check
pnpm -C packages/api-types test
```

Run `generate` after you change something bots can see. `check` fails if the generated files are out of date. `src/gateway.ts` is written by hand.
