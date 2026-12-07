import type { MetadataRoute } from "next";

// Search engines must be able to crawl so they can read the noindex signals;
// blocking them entirely can leave bare URLs listed in results. Everything
// else, especially AI and archive crawlers, stays disallowed.
const searchEngines = [
  "Googlebot",
  "Googlebot-Image",
  "Googlebot-News",
  "Bingbot",
  "Slurp",
  "DuckDuckBot",
  "Baiduspider",
  "YandexBot",
  "Sogou",
  "Exabot",
  "Applebot",
];

const blocked = [
  "Applebot-Extended",
  "ia_archiver",
  "GPTBot",
  "ChatGPT-User",
  "OAI-SearchBot",
  "Google-Extended",
  "CCBot",
  "ClaudeBot",
  "Claude-Web",
  "anthropic-ai",
  "PerplexityBot",
  "Bytespider",
  "Amazonbot",
  "FacebookBot",
  "Meta-ExternalAgent",
  "cohere-ai",
  "Diffbot",
  "ImagesiftBot",
  "Omgilibot",
  "Timpibot",
  "YouBot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", disallow: "/" },
      { userAgent: searchEngines, allow: "/" },
      { userAgent: blocked, disallow: "/" },
    ],
  };
}
