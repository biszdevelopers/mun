import WikiArticle, { type ArticleMetadata } from "../WikiArticle";
import styles from "./theme.module.css";

export const articleMetadata = {
  title: "2027 Theme Details",
  category: {
    title: "Conference",
  },
} satisfies ArticleMetadata;

export default function Article() {
  return (
    <WikiArticle metadata={articleMetadata}>
      <p>
        Thank you for choosing to participate in the 2027 conference! The theme for this year is...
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
        Our interconnected world demands
        that we reconsider how responsibility is assigned, shared, and
        ultimately fulfilled.
      </p>
      
      <h2>Committee Topics</h2>
      <p>Each committee has their own corresponding topics and problems to discuss.</p>
      <p>This year BISZMUN only offers the following five committees:</p>
      <div className={styles.committees}>
        <section id="ga" className={styles.committee}>
          <h3>GA</h3>
          <p className="text-muted-foreground">
            The <strong>General Assembly</strong> brings all UN member states together to debate global challenges and develop shared solutions.
          </p>
          <ol>
            <li>
              Addressing the existential threats posed by sea-level rise to Small Island
              Developing States and low-lying coastal regions
            </li>
            <li>
              Establishing Legal Frameworks for Commercial Extraction of
              Extraterrestrial Resources
            </li>
          </ol>
        </section>
        <section id="hrc" className={styles.committee}>
          <h3>HRC</h3>
          <p className="text-muted-foreground">
            The <strong>Human Rights Council</strong> promotes and protects human rights worldwide, addressing violations and advancing dignity for all.
          </p>
          <ol>
            <li>
              Protecting Victims of Forced Criminality in Southeast Asian Cyber-Scam
              Compounds
            </li>
            <li>
              Protecting Indigenous Land Rights in the Extraction of Critical Energy
              Transition Minerals
            </li>
          </ol>
        </section>
        <section id="ecosoc" className={styles.committee}>
          <h3>ECOSOC</h3>
          <p className="text-muted-foreground">
            The <strong>Economic and Social Council</strong> coordinates international cooperation on economic, social, and sustainable development challenges.
          </p>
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
          <h3>DISEC</h3>
          <p className="text-muted-foreground">
            The <strong>Disarmament and International Security Committee</strong> examines disarmament and threats to international security, working to reduce risks and strengthen peace.
          </p>
          <ol>
            <li>
              Establishing Standards for Meaningful Human Control over Lethal Autonomous
              Weapons
            </li>
            <li>
              Preventing the Proliferation of Weaponized Commercial Drones to Non-State
              Armed Groups
            </li>
          </ol>
        </section>
        <section id="security-council" className={styles.committee}>
          <h3>Security Council</h3>
          <p className="text-muted-foreground">
            The <strong>United Nations Security Council</strong> holds primary responsibility for maintaining international peace and security and responding to conflicts.
          </p>
          <ol>
            <li>
              Preventing a Security Vacuum in Southern Lebanon Following the Termination
              of UNIFIL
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
