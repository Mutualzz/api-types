# mutualzz-api-types

Names, numbers and routes of the [Mutualzz bot API](https://docs.mutualzz.com) for Rust.

```sh
cargo add mutualzz-api-types
```

```rust
use mutualzz_api_types::{ButtonStyle, ComponentType, PermissionFlags, Routes};
use serde_json::json;

let button = json!({
    "type": ComponentType::Button,
    "style": ButtonStyle::Primary,
    "label": "Flip again",
    "customId": "coin:again"
});

let permissions = json!(PermissionFlags::KICK_MEMBERS | PermissionFlags::BAN_MEMBERS);
assert_eq!(permissions, "1536");

assert_eq!(Routes::channel_messages("123"), "/channels/123/messages");
```

The API sends permissions and flags as text, and so does this crate. A number it doesn't know yet becomes `Unknown`.

There are no types for messages, commands and events yet.
