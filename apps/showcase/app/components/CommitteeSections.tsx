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
    icon: Globe2,
  },
  {
    id: "hrc",
    level: "Beginner",
    title: "HRC",
    name: "Human Rights Council",
    icon: Scale,
  },
  {
    id: "ecosoc",
    level: "Intermediate",
    title: "ECOSOC",
    name: "Economic and Social Council",
    icon: Sprout,
  },
  {
    id: "disec",
    level: "Intermediate",
    title: "DISEC",
    name: "Disarmament and International Security Committee",
    icon: ShieldOff,
  },
  {
    id: "security-council",
    level: "Advanced",
    title: "Security Council",
    name: "United Nations Security Council",
    icon: ShieldCheck,
  },
];

export default function CommitteeSections() {
  return committees.map(({ id, name, level, icon: Icon }) => (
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
