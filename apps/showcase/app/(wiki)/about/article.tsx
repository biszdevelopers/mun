import WikiArticle, { type ArticleMetadata } from "../WikiArticle";

export const articleMetadata = {
  title: "About BISZMUN",
  category: {
    title: "Conference",
  },
} satisfies ArticleMetadata;

export default function Article() {
  return (
    <WikiArticle metadata={articleMetadata}>
      <h2>Conference</h2>
      <p>
        BISZMUN is a Model United Nations conference hosted by{" "}
        <a href="/transportation">BASIS International School Shenzhen</a>'s{" "}
        <a
          target="_blank"
          href="https://biszweb.club/clubs/model_united_nations/2026-2027"
        >
          Model United Nations
        </a>{" "}
        club.
      </p>

      <p>
        Our Model United Nations club serves as a platform for students to practice research,
        communication and diplomacy skills. Not only do we host workshops to
        introduce new members to these skills, we practice them with a multitude
        of other delegates through cross school conferences throughout the year.
        This serves as an introduction to global affairs and international
        relations as students are encouraged to collaborate to mitigate global
        issues.
      </p>

      <figure>
        <img
          src="https://assets.bisz.dev/444f489240a9c9279f61690c9a6e9c479c19af95353aee8a596382fbdf58444c"
          alt="BISZMUN members together at a conference in 2025"
          loading="lazy"
          style={{ maxWidth: "100%", height: "auto" }}
        />
        <figcaption><i>The wrong place with the right guys (2025)</i></figcaption>
      </figure>

      <h2>Contacts</h2>
      <p>You can contact us through a variety of methods specified in our <a href="/contact">Contact Us</a> page!</p>
    </WikiArticle>
  );
}
