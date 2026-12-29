# Mutualzz.ApiTypes

Names, numbers and routes of the [Mutualzz bot API](https://docs.mutualzz.com) for .NET 8 and newer.

```sh
dotnet add package Mutualzz.ApiTypes
```

```csharp
using System.Text.Json.Nodes;
using Mutualzz.ApiTypes;

var button = new JsonObject
{
    ["type"] = (int)ComponentType.Button,
    ["style"] = (int)ButtonStyle.Primary,
    ["label"] = "Flip again",
    ["customId"] = "coin:again",
};

var permissions = (PermissionFlags.KickMembers | PermissionFlags.BanMembers).ToString("D");

var route = Routes.ChannelMessages("123");
```

The API sends permissions and flags as text. `ToString("D")` gives you that text. Without `"D"`, you get the names.

There are no types for messages, commands and events yet.
