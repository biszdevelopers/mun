"use client";

import Image from "next/image";
import styles from "./hero-gallery.module.css";

const heroImages = [
  {
    src: "https://assets.bisz.dev/741ed5a49ef18c32c537032cf234a0abf9a7e46a7120531a6df08565f58fc3e7",
    alt: "Delegates gathered for a conference session",
    label: "Opening session",
  },
  {
    src: "https://assets.bisz.dev/02a2516720c088e49b5cc571b29bfdf9f2814116aa6c07fef4556c914e159d50",
    alt: "Students collaborating during a Model United Nations event",
    label: "Collaboration",
  },
  {
    src: "https://assets.bisz.dev/444f489240a9c9279f61690c9a6e9c479c19af95353aee8a596382fbdf58444c",
    alt: "Attendees at a BISZ Model United Nations gathering",
    label: "Conference community",
  },
] as const;

export default function HeroGallery() {
  return (
    <div className={styles.gallery} aria-label="Conference photos">
      {heroImages.map((image, index) => (
        <figure
          key={image.src}
          className={`${styles.frame} ${index === 0 ? styles.lead : ""}`}
        >
          <Image
            src={image.src}
            alt={image.alt}
            fill
            loading="eager"
            unoptimized
            sizes={
              index === 0
                ? "(max-width: 760px) calc(100vw - 48px), 740px"
                : "(max-width: 760px) calc(100vw - 48px), 364px"
            }
          />
          <figcaption>
            <span>{String(index + 1).padStart(2, "0")}</span>
            {image.label}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
