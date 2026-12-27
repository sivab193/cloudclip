package com.cloudclip.keyboard

// A small, bundled, frequency-ordered English word list for on-device word
// completion. It never changes at runtime: typed text is not learned or
// stored, so suggestions come only from this static list.
internal object LocalWords {
  private val WORDS = arrayOf(
    "the", "and", "that", "have", "for", "not", "with", "you", "this", "but",
    "his", "from", "they", "say", "her", "she", "will", "one", "all", "would",
    "there", "their", "what", "out", "about", "who", "get", "which", "when", "make",
    "can", "like", "time", "just", "him", "know", "take", "people", "into", "year",
    "your", "good", "some", "could", "them", "see", "other", "than", "then", "now",
    "look", "only", "come", "its", "over", "think", "also", "back", "after", "use",
    "two", "how", "our", "work", "first", "well", "way", "even", "new", "want",
    "because", "any", "these", "give", "day", "most", "us", "going", "great", "something",
    "please", "thanks", "thank", "sorry", "hello", "hey", "sure", "okay", "yes", "maybe",
    "today", "tomorrow", "yesterday", "morning", "evening", "night", "week", "month", "later", "soon",
    "meeting", "schedule", "call", "email", "message", "reply", "question", "answer", "update", "project",
    "report", "document", "file", "folder", "download", "upload", "share", "link", "attachment", "review",
    "address", "number", "phone", "contact", "name", "location", "place", "street", "city", "country",
    "family", "friend", "mother", "father", "brother", "sister", "parents", "children", "husband", "wife",
    "love", "happy", "sad", "excited", "tired", "hungry", "thirsty", "busy", "free", "available",
    "weather", "rain", "sunny", "cold", "warm", "hot", "snow", "wind", "storm", "cloud",
    "food", "dinner", "lunch", "breakfast", "coffee", "tea", "water", "restaurant", "order", "delivery",
    "money", "price", "cost", "budget", "payment", "bank", "account", "card", "cash", "invoice",
    "school", "university", "class", "teacher", "student", "homework", "exam", "study", "lesson", "course",
    "health", "doctor", "hospital", "medicine", "appointment", "sick", "pain", "rest", "exercise", "sleep",
    "travel", "trip", "flight", "hotel", "ticket", "airport", "train", "car", "drive", "road",
    "music", "movie", "book", "game", "show", "play", "watch", "listen", "read", "write",
    "computer", "phone", "internet", "app", "software", "device", "battery", "screen", "button", "settings",
    "important", "different", "possible", "available", "interesting", "difficult", "easy", "simple", "quick", "slow",
    "beautiful", "amazing", "wonderful", "perfect", "terrible", "awful", "funny", "serious", "strange", "normal",
    "because", "although", "however", "therefore", "meanwhile", "otherwise", "actually", "basically", "definitely", "probably",
    "remember", "forget", "understand", "explain", "describe", "suggest", "decide", "agree", "disagree", "promise",
    "morning", "afternoon", "weekend", "holiday", "birthday", "anniversary", "vacation", "deadline", "appointment", "reminder",
    "office", "company", "business", "client", "customer", "manager", "employee", "colleague", "team", "department",
    "price", "discount", "sale", "offer", "coupon", "shipping", "receipt", "refund", "warranty", "purchase",
    "question", "problem", "solution", "issue", "mistake", "error", "fix", "improve", "change", "update",
    "social", "media", "post", "comment", "follow", "friend", "group", "channel", "video", "photo",
    "congratulations", "welcome", "goodbye", "please", "definitely", "absolutely", "certainly", "obviously", "unfortunately", "fortunately",
    "wonderful", "fantastic", "excellent", "brilliant", "awesome", "incredible", "fabulous", "gorgeous", "lovely", "pleasant",
    "information", "communication", "conversation", "relationship", "experience", "opportunity", "environment", "government", "organization", "technology",
    "development", "management", "performance", "application", "presentation", "conference", "negotiation", "collaboration", "implementation", "documentation",
    "security", "privacy", "password", "login", "account", "verification", "authentication", "permission", "access", "encrypted",
    "keyboard", "clipboard", "suggestion", "prediction", "autocorrect", "typing", "language", "dictionary", "spelling", "grammar",
  )

  fun complete(prefix: String, limit: Int): List<String> {
    if (prefix.length < 2 || limit <= 0) return emptyList()
    val lower = prefix.lowercase()
    val matches = ArrayList<String>(limit)
    for (word in WORDS) {
      if (matches.size >= limit) break
      if (word.length > lower.length && word.startsWith(lower) && !matches.contains(word)) {
        matches.add(applyCase(word, prefix))
      }
    }
    return matches
  }

  private fun applyCase(word: String, prefix: String): String =
    if (prefix.first().isUpperCase()) word.replaceFirstChar { it.uppercaseChar() } else word
}
