import WikiArticle, { type ArticleMetadata } from "../WikiArticle";
import styles from "./transportation.module.css";

export const articleMetadata = {
  title: "Transportation",
  category: {
    title: "Conference",
  },
} satisfies ArticleMetadata;

// Campus coordinates from the school's official contact page (GCJ-02).
const mapUrl = `https://www.amap.com/ssr/embed/place?${new URLSearchParams({
  lng: "113.921694",
  lat: "22.503762",
  name: "BASIS International School Shenzhen",
  address: "深圳市南山区沿山路198号",
  zoom: "16",
  platform: "pc",
  src: "bisz-mun",
})}`;

export default function Article() {
  return (
    <WikiArticle metadata={articleMetadata}>
      <h2 id="address">Address</h2>
      <p className={styles.address}>
        BASIS International School Shenzhen
        <br />
        No.198, Yanshan Road,
        <br />
        Nanshan District, Shenzhen, Guangdong, China
      </p>
      <iframe
        className={styles.map}
        src={mapUrl}
        title="Amap: No.198, Yanshan Road, Nanshan District, Shenzhen"
        width="100%"
        height="450"
        loading="lazy"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
      <p>
        Other information regarding{" "}
        <strong>
          residence, transportation methods, and other essential information
        </strong>{" "}
        are still being drafted. Please check back later for updates.
      </p>
    </WikiArticle>
  );
}
