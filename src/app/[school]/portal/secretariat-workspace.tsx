"use client";

import { useState } from "react";
import SecretariatEnrollmentDesk from "./secretariat-enrollment-desk";
import StudentRegistry from "./student-registry";
import styles from "./secretariat-workspace.module.css";

type Section = "enrollments" | "students";

export default function SecretariatWorkspace({
  schoolSlug,
  canManagePolicy,
}: {
  schoolSlug: string;
  canManagePolicy: boolean;
}) {
  const [section, setSection] = useState<Section>("enrollments");

  return (
    <div className={styles.workspace}>
      <nav className={styles.navigation} aria-label="Módulos da Secretaria">
        <button
          type="button"
          className={section === "enrollments" ? styles.activeTab : styles.tab}
          onClick={() => setSection("enrollments")}
          aria-current={section === "enrollments" ? "page" : undefined}
        >
          <span>01</span>
          Matrículas
        </button>
        <button
          type="button"
          className={section === "students" ? styles.activeTab : styles.tab}
          onClick={() => setSection("students")}
          aria-current={section === "students" ? "page" : undefined}
        >
          <span>02</span>
          Estudantes
        </button>
      </nav>
      {section === "enrollments" ? (
        <SecretariatEnrollmentDesk
          schoolSlug={schoolSlug}
          canManagePolicy={canManagePolicy}
        />
      ) : (
        <StudentRegistry schoolSlug={schoolSlug} />
      )}
    </div>
  );
}
