import { ExternalLink, Globe2, Scale, ShieldCheck, ShieldOff, Sprout } from "lucide-react";
import Link from "next/link";

import styles from "./CommitteeSections.module.css";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";

const committees = [
  {
    id: "ga",
    level: "Beginner",
    title: "GA",
    name: "General Assembly",
    description:
      "Bring nations together to debate global challenges and build shared solutions.",
    icon: Globe2,
  },
  {
    id: "hrc",
    level: "Beginner",
    title: "HRC",
    name: "Human Rights Council",
    description:
      "Explore how international cooperation can protect human rights and dignity for all.",
    icon: Scale,
  },
  {
    id: "ecosoc",
    level: "Intermediate",
    title: "ECOSOC",
    name: "Economic and Social Council",
    description:
      "Shape ideas for sustainable development, economic cooperation, and social progress.",
    icon: Sprout,
  },
  {
    id: "disec",
    level: "Intermediate",
    title: "DISEC",
    name: "Disarmament and International Security Committee",
    description:
      "Address disarmament and international security through dialogue and collective action.",
    icon: ShieldOff,
  },
  {
    id: "security-council",
    level: "Advanced",
    title: "Security Council",
    name: "United Nations Security Council",
    description:
      "Confront threats to international peace and work toward lasting conflict resolution.",
    icon: ShieldCheck,
  },
];

export default function CommitteeSections() {
  return committees.map(({ id, name, description, level, icon: Icon }) => (
    <section
      key={id}
      id={id}
      className={styles.scene}
      aria-labelledby={`${id}-title`}
      data-committee-section
    >
      <Icon className={styles.icon} strokeWidth={1} aria-hidden="true" />
      <div className={styles.copy}>
        <h2 id={`${id}-title`} className={styles.title}>
          {name}
        </h2>
        <p className={styles.description}>{description}</p>
        <Alert role="group" aria-label={`${name} leadership`} className={styles.leadership}>
          <div className={styles.level}>
            <span>{level} Committee</span>
            <Link href="/theme#levels">(see level specifications)</Link>
          </div>
          <dl className={styles.leadershipList}>
            <div>
              <dt>President</dt>
              <dd>To be decided</dd>
            </div>
            <div>
              <dt>Deputy President</dt>
              <dd>To be decided</dd>
            </div>
          </dl>
        </Alert>
        <div className={styles.actions}>
          <Button asChild>
            <Link href={`/theme#${id}`}>See topic details</Link>
          </Button>
          <Button asChild variant="outline" className="bg-white/50 text-primary hover:bg-white/50">
            <a href="https://bisz.me/Chairs2027" target="_blank" rel="noopener noreferrer">
              Sign up for this position
              <ExternalLink aria-hidden="true" />
            </a>
          </Button>
        </div>
      </div>
    </section>
  ));
}
