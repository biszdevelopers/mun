import WikiArticle, { type ArticleMetadata } from "../WikiArticle";
import HeroGallery from "./HeroGallery";

export const articleMetadata = {
  title: "Remote Image Loading Demo",
  category: {
    title: "Resources",
    link: "/",
    children: { title: "Authoring" },
  },
} satisfies ArticleMetadata;

export default function Article() {
  return (
    <WikiArticle metadata={articleMetadata}>
      <p>
        This page exercises the article loading lifecycle with three hero images
        served from assets.bisz.dev. One progress bar covers server rendering,
        client hydration, fonts, and media preparation. The article, table of
        contents, and decoded images appear together when the bar finishes.
      </p>

      <HeroGallery />

      <h2>How the loading signal works</h2>
      <p>
        The article shell builds the table of contents and prepares every image,
        including those below the fold. It waits for fonts and image decoding
        before allowing the shared progress bar to finish.
      </p>

      <h2>What to watch for</h2>
      <p>
        Start from another wiki page and follow the demo link without a full
        browser reload. The top bar should remain in progress while the remote
        images are fetched. The complete page should appear immediately when the
        bar reaches the end, with no separate gallery or outline reveal.
      </p>

      <h2>Remote asset behavior</h2>
      <p>
        The images come from assets.bisz.dev. Cached responses still get a
        short, visible progress transition. Failed requests settle without
        leaving the page stuck behind the loading bar.
      </p>
    </WikiArticle>
  );
}
