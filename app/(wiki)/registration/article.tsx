import WikiArticle, { type ArticleMetadata } from "../WikiArticle";

export const articleMetadata = {
  title: "Registration",
  category: { title: "Participate" },
} satisfies ArticleMetadata;

export default function Article() {
  return (
    <WikiArticle metadata={articleMetadata}>
      

      <h2>General registration information</h2>
      <p>
        All registration forms and applications are handled through{" "}
        <a href="https://my.biszmun.org">My BISZMUN</a>. Below you can find an
        overview of the registration process and key dates.
      </p>
      <p>
        Registration fees are negotiated between each attendee&apos;s school and
        BISZ. Participants do not need to arrange payment individually at this
        stage. Additional charges may apply for activities such as casual events,
        if offered.
      </p>
      <p>
        Registration dates and deadlines are listed below and on the{" "}
        <a href="/schedule">schedule page</a>. The schedule also lists January 15,
        2027 as the payment deadline.
      </p>

      <h2>Form 1</h2>
      <p>
        Form 1 opens on <strong>Monday, November 30, 2026</strong> and is due by{" "}
        <strong>December 27, 2026</strong>. Complete and submit it through{" "}
        <a href="https://my.biszmun.org">My BISZMUN</a>.
      </p>

      <h2>Form 2</h2>
      <p>
        Form 2 opens on <strong>January 4, 2027</strong> and is due by{" "}
        <strong>January 11, 2027</strong>. Complete and submit it through{" "}
        <a href="https://my.biszmun.org">My BISZMUN</a>.
      </p>

      <h2>Chair applications</h2>
      <p>
        Chair applications open on <strong>Monday, November 30, 2026</strong>,
        with a deadline of <strong>December 18, 2026</strong>. Applications are
        reviewed on a rolling basis, so we encourage you to apply early through{" "}
        <a href="https://my.biszmun.org">My BISZMUN</a>.
      </p>

      <h2>Other applications</h2>
      <p>
        Additional applications may be introduced in the future. Check{" "}
        <a href="https://my.biszmun.org">My BISZMUN</a> and the{" "}
        <a href="/schedule">schedule page</a> for updates and any new deadlines.
      </p>
    </WikiArticle>
  );
}
