# mutualzz-api-types

Names, numbers and routes of the [Mutualzz bot API](https://docs.mutualzz.com) for C++17 and newer. It's one header without dependencies.

```cmake
include(FetchContent)
FetchContent_Declare(
  mutualzz-api-types
  URL https://git.mutualzz.com/mutualzz/mutualzz/releases/download/api-types-v0.1.0/mutualzz-api-types-cpp-0.1.0.tar.gz)
FetchContent_MakeAvailable(mutualzz-api-types)

target_link_libraries(bot PRIVATE mutualzz::api-types)
```

```cpp
#include <mutualzz/api_types.hpp>
#include <nlohmann/json.hpp>

const nlohmann::json button = {
    {"type", mutualzz::ComponentType::Button},
    {"style", mutualzz::ButtonStyle::Primary},
    {"label", "Flip again"},
    {"customId", "coin:again"},
};

const std::string permissions = toText(mutualzz::PermissionFlags::KickMembers |
                                       mutualzz::PermissionFlags::BanMembers);

const std::string route = mutualzz::Routes::channelMessages("123");
```

The API sends permissions and flags as text. `toText` gives you that text.

There are no types for messages, commands and events yet.
