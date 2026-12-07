import { Field, formClasses } from "@/src/components/ui/field";
import { EditorChoices } from "./editor-fields";
import type { CourseDetails } from "./course-working-copy";

export interface CourseDetailChoices {
  topicChoices: ReadonlyArray<{ id: string; name: string }>;
  specialisationChoices: ReadonlyArray<{ id: string; name: string }>;
}

export function CourseDetailsFields({ details, choices, onChange, creating, titleError }: {
  details: CourseDetails;
  choices: CourseDetailChoices;
  onChange: (change: Partial<CourseDetails>) => void;
  creating?: boolean;
  titleError?: string;
}) {
  return (
    <>
      <Field id={creating ? "course-working-title" : "course-title"} label={creating ? "Working title" : "Course title"}
        required={creating} value={details.title} error={titleError} onChange={(event) => onChange({ title: event.currentTarget.value })} />
      <div className={formClasses.field}>
        <label htmlFor="course-summary">Course summary</label>
        <textarea id="course-summary" rows={4} value={details.summary}
          onChange={(event) => onChange({ summary: event.currentTarget.value })} />
      </div>
      <EditorChoices label="Course topics" choices={choices.topicChoices} selected={details.topic_ids}
        empty="No course topics are available." onChange={(topic_ids) => onChange({ topic_ids })} />
      <EditorChoices label="Specialisations" choices={choices.specialisationChoices} selected={details.specialisation_ids}
        empty="No specialisations are available." onChange={(specialisation_ids) => onChange({ specialisation_ids })} />
    </>
  );
}
