import { randomUUID } from "node:crypto";

export const dataScienceGoal = "Data Science";

export const topicNames = {
  rows: "Iterating over records",
  mean: "Calculating arithmetic means",
  groups: "Summarising records by group",
};

type Topic = keyof typeof topicNames;

const dataset = `A fictional library recorded the number of books borrowed in four sessions:

\`\`\`python
records = [
    {"branch": "Oak", "books": 4},
    {"branch": "Pine", "books": 2},
    {"branch": "Oak", "books": 6},
    {"branch": "Pine", "books": 4},
]
\`\`\`

Each dictionary is one session. The branch can repeat because each session is a separate observation.`;

type Lesson = { key: string; title: string; body_markdown: string };
type Question = { key: string; topic: Topic; prompt: string; answer: boolean; explanation: string };
type CourseQuestion = Question & { lesson: string };
type Course = { title: string; summary: string; lessons: Lesson[]; questions: CourseQuestion[] };

const foundations: Course = {
  title: "Python Foundations for Data Analysis",
  summary: "Read Python records and calculate the total and mean of a numeric field.",
  lessons: [
    { key: "read-rows", title: "Read each record", body_markdown: `${dataset}

Use \`for row in records:\` to visit the dictionaries in order. Use \`row["books"]\` inside the loop to read the count for the current session.` },
    { key: "total-mean", title: "Calculate a total and mean", body_markdown: `Start the total at zero before the loop. Add each session count to the running total.

\`\`\`python
total = 0
for row in records:
    total += row["books"]
mean = total / len(records)
\`\`\`

The running totals are 4, 6, 12, and 16. Divide 16 by 4 sessions to get a mean of 4 books per session. Check that there is at least one row before dividing when working with an unfamiliar dataset.` },
  ],
  questions: [
    { key: "visit-rows", lesson: "read-rows", topic: "rows", prompt: "Does a loop over the library records visit four dictionaries?", answer: true, explanation: "The list has four elements, with one session dictionary per element." },
    { key: "read-field", lesson: "read-rows", topic: "rows", prompt: "Inside the loop, does row[\"books\"] refer to the total for all four sessions?", answer: false, explanation: "It is the count for the current session. The running total is stored separately." },
    { key: "mean", lesson: "total-mean", topic: "mean", prompt: "Is the mean number of books borrowed per session 4?", answer: true, explanation: "The sum is 16 books across four sessions, so 16 divided by 4 is 4." },
    { key: "denominator", lesson: "total-mean", topic: "mean", prompt: "Should you divide the total by the number of branches to calculate the mean per session?", answer: false, explanation: "The unit of observation is the session, so the denominator is the number of sessions." },
  ],
};

const exploration: Course = {
  title: "Exploratory Data Analysis with Python",
  summary: "Summarise session records by branch and interpret the comparison.",
  lessons: [
    { key: "group-rows", title: "Accumulate counts by branch", body_markdown: `${dataset}

Use one dictionary for totals and another for session counts. The branch is the key in both dictionaries.

\`\`\`python
totals = {}
counts = {}
for row in records:
    branch = row["branch"]
    totals[branch] = totals.get(branch, 0) + row["books"]
    counts[branch] = counts.get(branch, 0) + 1
\`\`\`

Oak has a total of 10 books and Pine has a total of 6. Both have two sessions.` },
    { key: "interpret-groups", title: "Compare group means", body_markdown: `Divide each branch total by its own session count.

\`\`\`python
for branch in totals:
    print(branch, totals[branch] / counts[branch])
\`\`\`

Oak averaged 5 books per session and Pine averaged 3. Oak's mean was higher by 2 books per session in these records. With only four observations, report the comparison for this dataset. More observations would help evaluate whether it holds across other sessions.` },
  ],
  questions: [
    { key: "group-key", lesson: "group-rows", topic: "groups", prompt: "Is branch the key used to group the session records?", answer: true, explanation: "Both dictionaries are keyed by the branch recorded in each session." },
    { key: "oak-total", lesson: "group-rows", topic: "groups", prompt: "Is Oak's total 6 books?", answer: false, explanation: "Oak's rows have counts 4 and 6, for a total of 10 books." },
    { key: "pine-mean", lesson: "interpret-groups", topic: "mean", prompt: "Is Pine's mean 3 books per session?", answer: true, explanation: "Pine borrowed 6 books across 2 sessions, so the mean is 3." },
    { key: "sample-limit", lesson: "interpret-groups", topic: "groups", prompt: "Do these four sessions establish that Oak always averages more books per session than Pine?", answer: false, explanation: "The comparison describes the observed sessions. Other sessions can give a different result." },
  ],
};

const diagnostic: Question[] = [
  { key: "loop-count", topic: "rows", prompt: "For records = [{\"books\": 4}, {\"books\": 2}], does for row in records visit two rows?", answer: true, explanation: "The loop visits each of the two dictionaries once." },
  { key: "loop-item", topic: "rows", prompt: "For records = [{\"books\": 4}, {\"books\": 2}], is row a list on the first iteration of for row in records?", answer: false, explanation: "The first element of the list is a dictionary, so row holds that dictionary." },
  { key: "current-row", topic: "rows", prompt: "For records = [{\"books\": 4}, {\"books\": 2}], does row[\"books\"] evaluate to 2 on the second iteration of for row in records?", answer: true, explanation: "The second dictionary stores 2 under the books key." },
];

export const dataScienceCases = [
  {
    key: "weak-rows", diagnosticAnswers: [false, true, false], expectedRowScore: 0,
    sequence: ["foundations", "exploration"],
    rationale: "The student answered 0 of 3 record iteration questions correctly. Foundations practises that skill and is the catalogue prerequisite for Exploratory Data Analysis.",
  },
  {
    key: "unknown-mean", diagnosticAnswers: [true, false, true], expectedRowScore: 3,
    sequence: ["foundations", "exploration"],
    rationale: "The student answered 3 of 3 record iteration questions correctly. Readiness for calculating means is unknown because the diagnostic did not assess it. Foundations comes first because it is a catalogue prerequisite.",
  },
  {
    key: "completed-foundations", diagnosticAnswers: [true, false, true], expectedRowScore: 3,
    foundationsAnswers: [true, false, true, true],
    sequence: ["exploration"],
    rationale: "The verified Foundations completion satisfies the catalogue prerequisite. Exploratory Data Analysis is the starting course. Foundations may be offered as optional refresher practice.",
  },
] as const;

export const dataScienceAssessmentPolicy = {
  version: 1, passing_percentage: 75, attempt_limit: 2, feedback: "immediate",
} as const;

export function buildDataScienceExample(topicIds: Record<Topic, string>) {
  function buildQuestion(question: Question, index: number) {
    const trueId = randomUUID();
    const falseId = randomUUID();
    return {
      id: randomUUID(), type: "true_false", position: index + 1,
      prompt: question.prompt, explanation: question.explanation,
      options: [{ id: trueId, position: 1, text: "True" }, { id: falseId, position: 2, text: "False" }],
      correct_option_id: question.answer ? trueId : falseId,
      topic_ids: [topicIds[question.topic]],
    };
  }

  function buildCourse(course: Course) {
    const lessonIds = Object.fromEntries(course.lessons.map(({ key }) => [key, randomUUID()]));
    const lessons = course.lessons.map(({ key, ...lesson }, index) => ({
      ...lesson, id: lessonIds[key], position: index + 1, required_for_completion: true,
    }));
    return {
      title: course.title, summary: course.summary,
      lessons,
      questions: course.questions.map((question, index) => {
        const lessonId = lessonIds[question.lesson];
        if (!lessonId) throw new Error(`Unmapped lesson for ${question.key}`);
        return { ...buildQuestion(question, index), lesson_ids: [lessonId] };
      }),
      lessonIds,
      questionKeys: course.questions.map(({ key }) => key),
    };
  }

  return {
    foundations: buildCourse(foundations), exploration: buildCourse(exploration),
    diagnostic: {
      title: "Data Science sample diagnostic",
      questions: diagnostic.map(buildQuestion),
      questionKeys: diagnostic.map(({ key }) => key),
    },
  };
}
