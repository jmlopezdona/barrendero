//! Language of the interface (RNF-9, add-i18n-foundation D5). Pure: the app reads the OS's
//! preferred languages and hands them to [`pick_language`].

use serde::{Deserialize, Serialize};

/// A language the interface is available in.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "lowercase")]
pub enum Language {
    Es,
    En,
}

impl Language {
    /// The language for a BCP 47 tag or a POSIX locale (`es-ES`, `es_419`, `EN-gb`), if the
    /// interface is available in it. Only the primary subtag counts.
    pub fn from_tag(tag: &str) -> Option<Self> {
        let primary = tag.split(['-', '_', '.', '@']).next()?.trim();
        if primary.eq_ignore_ascii_case("es") {
            Some(Self::Es)
        } else if primary.eq_ignore_ascii_case("en") {
            Some(Self::En)
        } else {
            None
        }
    }
}

/// The interface language for the OS's preferred languages, most preferred first: the first one
/// the interface is available in, or English if none is (decision of the user, RNF-9).
pub fn pick_language<'a>(preferred: impl IntoIterator<Item = &'a str>) -> Language {
    preferred
        .into_iter()
        .find_map(Language::from_tag)
        .unwrap_or(Language::En)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn spanish_in_any_regional_variant() {
        assert_eq!(pick_language(["es-ES"]), Language::Es);
        assert_eq!(pick_language(["es_419"]), Language::Es);
        assert_eq!(pick_language(["es-MX"]), Language::Es);
        assert_eq!(pick_language(["es"]), Language::Es);
    }

    #[test]
    fn english_in_any_case() {
        assert_eq!(pick_language(["EN-gb"]), Language::En);
        assert_eq!(pick_language(["en_US.UTF-8"]), Language::En);
    }

    #[test]
    fn the_first_available_language_wins() {
        assert_eq!(pick_language(["ca-ES", "es-ES"]), Language::Es);
        assert_eq!(pick_language(["de-DE", "en-US"]), Language::En);
        assert_eq!(pick_language(["en-US", "es-ES"]), Language::En);
    }

    #[test]
    fn english_when_no_language_is_available() {
        assert_eq!(pick_language(["de-DE"]), Language::En);
        assert_eq!(pick_language([]), Language::En);
        assert_eq!(pick_language([""]), Language::En);
    }

    #[test]
    fn similar_tags_are_not_mistaken() {
        assert_eq!(Language::from_tag("est-EE"), None);
        assert_eq!(Language::from_tag("eu-ES"), None);
    }

    #[test]
    fn serializes_as_the_tag() {
        assert_eq!(serde_json::to_string(&Language::Es).unwrap(), "\"es\"");
        assert_eq!(serde_json::to_string(&Language::En).unwrap(), "\"en\"");
    }
}
