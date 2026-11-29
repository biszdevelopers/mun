import WikiArticle, { type ArticleMetadata } from "../WikiArticle";

export const articleMetadata = {
  title: "Contact Us",
  category: {
    title: "Conference",
  },
} satisfies ArticleMetadata;

export default function Article() {
  return (
    <WikiArticle metadata={articleMetadata}>
      <p>
        Get in touch with the BISZ MUN Club for conference enquiries, or contact
        Devclub and IT Support for help with the website.
      </p>

      <h2>Leaders of BISZ MUN Club</h2>
      <p>
        <strong>Emma Lin</strong>
        <br />
        <a href="mailto:Ching.Lin90571-bisz@basischina.com">
          Ching.Lin90571-bisz@basischina.com
        </a>
      </p>
      <p>
        <strong>Jayden Lee</strong>
        <br />
        <a href="mailto:JaydenJiaXing.Lee17509-bisz@basischina.com">
          JaydenJiaXing.Lee17509-bisz@basischina.com
        </a>
      </p>

      <h2>Devclub and IT Support</h2>
      <p>
        <strong>Eric Wong</strong>
        <br />
        <a href="mailto:ChunPing.Wong12024-bisz@basischina.com">
          ChunPing.Wong12024-bisz@basischina.com
        </a>
      </p>
      <p>
        <strong>Richard Jiang</strong>
        <br />
        <a href="mailto:Zhiyu.Jiang90454-bisz@basischina.com">
          Zhiyu.Jiang90454-bisz@basischina.com
        </a>
      </p>
    </WikiArticle>
  );
}
