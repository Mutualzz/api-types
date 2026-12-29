#![doc = include_str!("../README.md")]

#[rustfmt::skip]
mod generated;
mod macros;

pub use generated::*;

#[cfg(test)]
mod tests {
    use serde_json::{from_value, json};

    use super::*;

    #[test]
    fn enums_are_numbers() {
        assert_eq!(json!(ComponentType::TextInput), json!(10));
        assert_eq!(
            from_value::<ComponentType>(json!(10)).unwrap(),
            ComponentType::TextInput
        );
    }

    #[test]
    fn new_numbers_stay_readable() {
        let kind = from_value::<ComponentType>(json!(999)).unwrap();
        assert_eq!(kind, ComponentType::Unknown(999));
        assert_eq!(json!(kind), json!(999));
    }

    #[test]
    fn flags_are_text() {
        let flags = PermissionFlags::KICK_MEMBERS | PermissionFlags::BAN_MEMBERS;
        assert_eq!(json!(flags), json!("1536"));
        assert_eq!(from_value::<PermissionFlags>(json!("1536")).unwrap(), flags);
        assert!(from_value::<PermissionFlags>(json!("kick")).is_err());
    }

    #[test]
    fn new_flags_are_kept() {
        let flags = from_value::<MessageFlags>(json!("1025")).unwrap();
        assert!(flags.contains(MessageFlags::EPHEMERAL));
        assert_eq!(json!(flags), json!("1025"));
    }

    #[test]
    fn routes_have_their_ids() {
        assert_eq!(Routes::current_user(), "/@me");
        assert_eq!(
            Routes::space_member_timeout("1", "2"),
            "/spaces/1/members/2/timeout"
        );
    }
}
