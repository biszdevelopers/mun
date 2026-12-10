import { UserRound } from "lucide-react";
import WikiArticle, { type ArticleMetadata } from "../WikiArticle";
import styles from "./theme.module.css";

export const articleMetadata = {
  title: "2027 Theme Details",
  category: {
    title: "Conference",
  },
} satisfies ArticleMetadata;

function CommitteeLeadership() {
  return (
    <dl className={styles.leadership}>
      {["President", "Deputy President"].map((role) => (
        <div key={role}>
          <dt><UserRound size={16} aria-hidden="true" />{role}</dt>
          <dd>To be decided</dd>
        </div>
      ))}
    </dl>
  );
}

export default function Article() {
  return (
    <WikiArticle metadata={articleMetadata}>
      <p>
        Thank you for choosing to participate in the 2027 conference! The theme
        for this year is...
      </p>
      <div className={styles.theme}>
        <span className={styles.quote}>Redefining Responsibilities</span>
        <p className={styles.description}>
          In a world where decisions cross borders and affect multiple
          communities, who bears the consequences and who should respond?
        </p>
      </div>

      <p className="pt-8">
        When decisions cross borders and affect communities unequally, who bears
        the consequences? Who should respond?
      </p>
      <p>
        Our interconnected world demands that we reconsider how responsibility
        is assigned, shared, and ultimately fulfilled.
      </p>

      <h2 id="levels">Levels</h2>
      <h3>Beginner</h3>
      <p>
        GA and HRC are suited to delegates who are new to Model United Nations
        or still building confidence. These committees offer a starting point
        for practising research, public speaking, negotiation, and resolution
        writing.
      </p>
      <h3>Intermediate</h3>
      <p>
        ECOSOC and DISEC are suited to delegates familiar with MUN procedures
        and debate. Delegates should be ready to research more complex issues,
        develop detailed proposals, and work with others to reach agreement.
      </p>
      <h3>Advanced</h3>
      <p>
        The Security Council is suited to experienced delegates who are
        comfortable with MUN procedures and sustained debate. Delegates should
        be prepared to examine complex security issues, defend their country’s
        position, and negotiate practical responses to competing priorities.
      </p>

      <h2>Committee Topics</h2>
      <p>
        Each committee has their own corresponding topics and problems to
        discuss.
      </p>
      <p>This year BISZMUN only offers the following five committees:</p>
      <div className={styles.committees}>
        <section id="ga" className={styles.committee}>
          <h3>GA (General Assembly)</h3>
          <div className={styles.level}>Beginner</div>
          <CommitteeLeadership />
          <ol>
            <li>
              Addressing the existential threats posed by sea-level rise to
              Small Island Developing States and low-lying coastal regions
            </li>
            <li>
              Establishing Legal Frameworks for Commercial Extraction of
              Extraterrestrial Resources
            </li>
          </ol>
        </section>
        <section id="hrc" className={styles.committee}>
          <h3>HRC (Human Rights Council)</h3>
          <div className={styles.level}>Beginner</div>
          <CommitteeLeadership />
          <ol>
            <li>
              Protecting Victims of Forced Criminality in Southeast Asian
              Cyber-Scam Compounds
            </li>
            <li>
              Protecting Indigenous Land Rights in the Extraction of Critical
              Energy Transition Minerals
            </li>
          </ol>
        </section>
        <section id="ecosoc" className={styles.committee}>
          <h3>ECOSOC (Economic and Social Council)</h3>
          <div className={styles.level}>Intermediate</div>
          <CommitteeLeadership />
          <ol>
            <li>
              Financing Equitable Access to Artificial Intelligence Computing
              Infrastructure
            </li>
            <li>
              Preventing Debt Bondage Through the Regulation of Migrant Worker
              Recruitment
            </li>
          </ol>
        </section>
        <section id="disec" className={styles.committee}>
          <h3>DISEC (Disarmament and International Security Committee)</h3>
          <div className={styles.level}>Intermediate</div>
          <CommitteeLeadership />
          <ol>
            <li>
              Establishing Standards for Meaningful Human Control over Lethal
              Autonomous Weapons
            </li>
            <li>
              Preventing the Proliferation of Weaponized Commercial Drones to
              Non-State Armed Groups
            </li>
          </ol>
        </section>
        <section id="security-council" className={styles.committee}>
          <h3>UNSC (United Nations Security Council)</h3>
          <div className={styles.level}>Advanced</div>
          <CommitteeLeadership />
          <ol>
            <li>
              Preventing a Security Vacuum in Southern Lebanon Following the
              Termination of UNIFIL
            </li>
            <li>
              Ensuring Accountability and Civilian Protection in Haiti's Gang
              Suppression Operations
            </li>
          </ol>
        </section>
      </div>
    </WikiArticle>
  );
}
