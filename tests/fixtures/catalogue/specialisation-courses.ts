type Question = readonly [prompt: string, answer: string, distractor1: string, distractor2: string, explanation: string];

type Lesson = {
  title: string;
  body: string;
  questions: readonly [Question, Question, Question];
};

type Course = {
  key: string;
  title: string;
  summary: string;
  topic: string;
  prerequisites: readonly string[];
  specialisations: readonly string[];
  resource: readonly [label: string, url: string];
  lessons: readonly [Lesson, Lesson];
};

export const foundationCourses: readonly Course[] = [
  {
    key: "python",
    title: "Programming Fundamentals with Python",
    summary: "Trace conditional logic, iterate over small collections, and write functions that return results.",
    topic: "Python control flow and functions",
    prerequisites: [],
    specialisations: ["software-engineering", "artificial-intelligence", "machine-learning", "mobile-development", "data-science", "game-development"],
    resource: ["Harvard CS50P OpenCourseWare", "https://cs50.harvard.edu/python/"],
    lessons: [
      {
        title: "Conditions and branches",
        body: "A Boolean expression evaluates to true or false. Python's `if` runs its block when the condition is true, and `else` handles the remaining cases. For a library with a limit of three books, `borrowed < 3` permits another checkout when the current count is two. Exactly three is a boundary case. Try the values 0, 2, 3, and 4 before deciding whether the rule behaves as intended.",
        questions: [
          ["With borrowed = 2, what does borrowed < 3 evaluate to?", "True", "False", "3", "Two is strictly less than three."],
          ["Which test catches whether the rule accidentally permits a fourth book?", "Test with borrowed = 3", "Test only with borrowed = 0", "Test only with borrowed = 1", "Exactly three is the first count at which another checkout must be refused."],
          ["Which expression checks that borrowed is exactly 3?", "borrowed == 3", "borrowed < 3", "borrowed > 3", "The equality operator compares two values."],
        ],
      },
      {
        title: "Loops and return values",
        body: "A `for` loop visits each element of a collection. To total checkout counts, initialise `total = 0` before the loop, then add each count inside it. A function can return the finished total to its caller, which can store it or use it in another calculation. Printing sends a representation to the screen. Try tracing the running total for counts 4, 0, and 2, then trace it for an empty list.",
        questions: [
          ["What total should the function return for counts [4, 0, 2]?", "6", "2", "3", "Adding the three counts gives six."],
          ["Where should total = 0 run?", "Before visiting the first item", "After adding every item", "Immediately before returning the answer", "Initialising once preserves additions from earlier iterations."],
          ["What lets the caller add 1 to the function's resulting total?", "Returning the total", "Printing the total only", "Naming the loop variable total", "A return value can be used as an operand in the caller."],
        ],
      },
    ],
  },
  {
    key: "logic",
    title: "Discrete Logic and Graph Foundations",
    summary: "Translate simple rules into logical expressions and trace reachability in directed graphs.",
    topic: "Propositional logic and directed graphs",
    prerequisites: [],
    specialisations: ["artificial-intelligence", "theory-of-computation"],
    resource: ["MIT OpenCourseWare Mathematics for Computer Science", "https://ocw.mit.edu/courses/6-042j-mathematics-for-computer-science-spring-2015/"],
    lessons: [
      {
        title: "Truth values and compound rules",
        body: "A proposition has a truth value. A conjunction, written A AND B, is true only when both statements are true. Inclusive OR is true when either or both are true. NOT flips a truth value. A lab admits a visitor when they have a reservation AND their ID is valid. Make a four-row table using the combinations of valid ID and reservation to check who can enter.",
        questions: [
          ["Can a visitor with a reservation and an invalid ID enter under the AND rule?", "No", "Yes, because one condition is true", "Yes, because reservations override ID", "A conjunction requires both conditions."],
          ["When is inclusive A OR B false?", "When both A and B are false", "When both A and B are true", "Whenever one is true", "Inclusive OR accepts every combination with at least one true input."],
          ["What is NOT true?", "False", "True", "Unknown", "Negation reverses a known Boolean truth value."],
        ],
      },
      {
        title: "Directed edges and reachability",
        body: "A directed edge A → B permits travel from A to B. A path is a sequence of edges followed in their indicated direction. If the campus shuttle has East → Hub and Hub → West, you can reach West from East in two steps. Cycles return to the starting vertex after at least one edge. For practice, add West → East and trace the resulting cycle.",
        questions: [
          ["With only East → Hub and Hub → West, where can East reach in two steps?", "West", "East", "Hub", "Following two successive directed edges ends at West."],
          ["Which single edge closes the three-stop directed cycle?", "West → East", "East → West", "East → Hub", "The new edge must take the path from West back to East."],
          ["With edges A → C and B → C only, can C reach A?", "No", "Yes, in one step", "Yes, by going through B", "C has no outgoing edge in this graph."],
        ],
      },
    ],
  },
  {
    key: "statistics",
    title: "Descriptive Statistics for Computing",
    summary: "Calculate measures of centre and compare groups using their observation counts and spread.",
    topic: "Descriptive statistics and group comparisons",
    prerequisites: [],
    specialisations: ["machine-learning", "data-science"],
    resource: ["OpenStax Introductory Statistics, Descriptive Statistics", "https://openstax.org/books/introductory-statistics-2e/pages/2-introduction"],
    lessons: [
      {
        title: "Mean, median, and range",
        body: "The mean is the sum divided by the count. To find the median, sort the observations and take the middle value, or average the middle pair for an even count. The range is the maximum minus the minimum. For commute times 4, 6, and 20 minutes, the mean is 10, the median is 6, and the range is 16. Try replacing 20 with 50 and compare how the three measures change.",
        questions: [
          ["What is the median of 4, 6, and 50?", "6", "20", "27", "The middle sorted value is still six."],
          ["What is the range of 3, 7, and 11?", "8", "7", "11", "Subtract the minimum (3) from the maximum (11)."],
          ["What is the mean of 2, 4, 4, and 10?", "5", "4", "20", "Divide the sum, 20, by the four observations."],
        ],
      },
      {
        title: "Interpreting small samples",
        body: "Report a group average alongside its count and a measure of spread. A group with two orders averaging 10 minutes contributes 20 minutes in total. A group with eight orders averaging 5 minutes contributes 40. Together the ten orders averaged 6 minutes. Averaging the two group means equally would answer a different question. Small samples describe the measured orders and give limited evidence about future orders.",
        questions: [
          ["What is the order-weighted mean when two orders took 10 minutes each and eight took 5 each?", "6 minutes", "7.5 minutes", "15 minutes", "The combined total is 60 minutes across 10 orders."],
          ["Which information helps readers judge how much data supports a reported average?", "The observation count", "The chart colour", "The number of decimal places", "A count tells readers how many observations produced the estimate."],
          ["Which conclusion follows from the example?", "The ten observed orders averaged six minutes", "Every future order will take six minutes", "The two groups contained equal numbers of orders", "The calculation describes the measured orders."],
        ],
      },
    ],
  },
  {
    key: "web-foundations",
    title: "Web and Interface Foundations",
    summary: "Explain an HTTP request and response, then identify the semantic controls in a web form.",
    topic: "HTTP and semantic interface controls",
    prerequisites: [],
    specialisations: ["web-development", "ui-ux-design", "human-computer-interaction", "cloud-computing", "cybersecurity"],
    resource: ["MDN Curriculum, Getting Started", "https://developer.mozilla.org/en-US/curriculum/"],
    lessons: [
      {
        title: "Requests and responses",
        body: "A browser requests a resource from a server. The server sends a response containing a status and sometimes a body. GET is used to retrieve a resource. A status of 200 indicates success, while 404 means the requested resource was not found. HTTPS protects traffic in transit between the endpoints. Sketch the request and response arrows for a campus timetable page.",
        questions: [
          ["Who initiates a request when a student opens a timetable page?", "The student's browser", "The server response body", "The requested page's status code", "The browser acts as the client and starts the exchange."],
          ["What does HTTP 404 report?", "The requested resource was not found", "The request succeeded", "The browser finished rendering", "404 is the not-found response status."],
          ["Which protocol protects the data in transit for a web request?", "HTTPS", "HTTP without TLS", "HTML", "HTTPS uses TLS to protect the connection."],
        ],
      },
      {
        title: "Meaningful controls and labels",
        body: "A form collects input. Give each field a visible label and associate it with the input, for example by matching the label's `for` to the input's `id`. Use a native button for actions and an anchor for navigation. Reserve placeholder text for short examples because it disappears as learners type. Sketch a campus reminder form with an email field and a submit button.",
        questions: [
          ["What should match the label's for value?", "The input's id", "The button's text", "The page heading", "The matching ID connects the label to that specific input."],
          ["Which element fits an action that submits the form?", "A native button", "A paragraph", "A heading", "A native submit button supplies the action and keyboard support."],
          ["Which label remains visible after a learner types their address?", "A persistent Email address label", "An example address placed only in the placeholder", "An unlabeled field", "The persistent label continues to identify a filled field."],
        ],
      },
    ],
  },
];

export const appliedSpecialisationCourses: readonly Course[] = [
  {
    key: "software-engineering",
    title: "Version Control and Software Testing",
    summary: "Make reviewable changes with Git and catch regressions with boundary-focused tests.",
    topic: "Version control and regression testing",
    prerequisites: ["python"],
    specialisations: ["software-engineering"],
    resource: ["MIT Missing Semester, version control and code quality", "https://missing.csail.mit.edu/"],
    lessons: [
      {
        title: "Commits, branches, and review",
        body: "A commit records a snapshot of staged changes and a message explaining the work. A branch is a named reference to a commit and moves as you add commits on it. Start a feature branch before changing a shared project, then review its diff before merging. For a library's overdue reminder, put the reminder logic and its test together so a reviewer can understand the behavioural change.",
        questions: [
          ["What should you inspect before committing?", "The staged diff", "Only the repository name", "The current date", "The staged diff shows the exact changes included in the commit."],
          ["What lets you develop a reminder without advancing the shared main branch?", "A feature branch", "An unrelated tag", "A second commit on main", "The independent branch reference advances as you commit on it."],
          ["Which commit message identifies a concrete change?", "Add overdue reminder for library loans", "Update stuff", "More edits", "The specific message explains the behaviour a reviewer should expect."],
        ],
      },
      {
        title: "Boundary and regression cases",
        body: "Arrange a test input, act by calling the function, then assert an independently known result. If a fee starts after day seven, days six, seven, and eight exercise both sides and the boundary. When a bug is fixed, retain a test that fails with the old behaviour so later changes can be checked automatically. Include a descriptive test name that states the condition and result.",
        questions: [
          ["Which day distinguishes 'after day seven' from 'on or after day seven'?", "Day seven", "Day eight", "Day ten", "At day seven the two interpretations disagree."],
          ["What assertion should a test for a 2-unit fee on day eight use?", "Compare the returned value with 2", "Compare the function with itself", "Only verify that the test started", "An independent expected value detects calculation errors."],
          ["What makes a useful regression test after fixing an off-by-one error?", "It fails under the original faulty rule", "It verifies unrelated UI text", "It skips the input that exposed the bug", "Keeping the reproducing scenario catches a return of the same defect."],
        ],
      },
    ],
  },
  {
    key: "artificial-intelligence",
    title: "Search and Planning for Artificial Intelligence",
    summary: "Represent planning problems as states and select a search strategy appropriate to action costs.",
    topic: "State-space search and planning",
    prerequisites: ["python", "logic"],
    specialisations: ["artificial-intelligence"],
    resource: ["Harvard CS50 AI OpenCourseWare, Search", "https://cs50.harvard.edu/ai/"],
    lessons: [
      {
        title: "States, actions, and goals",
        body: "A state records enough information to determine available actions and whether a goal has been reached. A successor is the state after applying one valid action. For a robot delivering books, record its current room and whether it carries the book. A goal test can check that the book has been dropped in the destination room. Draw three states that distinguish pickup, travel, and drop-off.",
        questions: [
          ["Why include whether the robot carries the book in the state?", "It affects whether drop-off is possible", "It replaces the current room", "It identifies the search queue size", "Two robot positions can match while their legal actions differ."],
          ["What is the successor of 'in foyer, carrying book' after moving to the library?", "In library, carrying book", "In foyer, book delivered", "In library, book missing", "Moving changes location and preserves the load."],
          ["What checks whether the delivery has finished?", "A goal test", "The number of available rooms", "The name of the first action", "The goal test evaluates whether a state satisfies the task."],
        ],
      },
      {
        title: "Breadth-first search and action costs",
        body: "Breadth-first search uses a first-in, first-out queue and expands shallower paths first. With equal action costs, the first goal path it finds uses the fewest actions. Track visited states to avoid re-enqueuing states in cycles. If action costs vary, uniform-cost search prioritises the lowest accumulated cost. Compare a one-step route that costs 8 with a two-step route costing 2 per step.",
        questions: [
          ["Which frontier order does breadth-first search use?", "First in, first out", "Last in, first out", "Highest accumulated cost first", "A FIFO queue expands earlier depths first."],
          ["What does a visited set prevent on a cyclic map?", "Repeatedly enqueuing the same states", "Every path from reaching a goal", "All actions from having costs", "Remembering seen states avoids cycling through them repeatedly."],
          ["Which route should uniform-cost search prefer in the example?", "The two-step route costing 4 total", "The one-step route costing 8", "Both always have the same cost", "The route priority uses summed action costs."],
        ],
      },
    ],
  },
  {
    key: "machine-learning",
    title: "Model Training and Evaluation Fundamentals",
    summary: "Identify features and labels, avoid data leakage, and interpret classification results against a baseline.",
    topic: "Supervised learning and model evaluation",
    prerequisites: ["python", "statistics"],
    specialisations: ["machine-learning"],
    resource: ["Google Machine Learning Crash Course", "https://developers.google.com/machine-learning/crash-course"],
    lessons: [
      {
        title: "Features, labels, and data splits",
        body: "In supervised learning, features are predictors available when a model makes its prediction, and the label is the recorded outcome during training. To predict overdue returns at checkout, previous borrowing history can be a feature and whether this loan became overdue is the label. Actual return date leaks future information. Use training data to fit the model, validation data to tune it, and held-out test data to assess the chosen model.",
        questions: [
          ["Which value is a valid checkout-time feature?", "The student's number of past loans", "This loan's actual return date", "Whether this loan will become overdue", "Only information already available at checkout can be used for that prediction."],
          ["What is the label for this task?", "Whether the current loan became overdue", "The loan ID format", "The number of training records", "The label is the measured outcome to be predicted."],
          ["Which data should be held out for the final performance assessment?", "Test data", "Training data", "The rows used to choose settings", "The held-out test data estimates performance after fitting and tuning."],
        ],
      },
      {
        title: "Baselines, precision, and recall",
        body: "If only 10 of 100 returns are overdue, always predicting on-time gives 90% accuracy and catches no late returns. Compare models against such a baseline. Precision is the fraction of positive predictions that really are positive. Recall is the fraction of actual positives found. If your model flags 8 loans, 6 are truly late, and 10 really are late, precision is 6/8 and recall is 6/10.",
        questions: [
          ["What is the recall in the eight-flag example?", "60%", "75%", "80%", "Recall uses the ten actual positives as its denominator."],
          ["What is the precision in that example?", "75%", "60%", "6%", "Six of the eight flagged loans were truly late."],
          ["Why report recall alongside accuracy when overdue returns are rare?", "High accuracy can hide missed late returns", "Recall equals accuracy for every dataset", "Accuracy cannot be calculated for two classes", "The majority baseline shows how high accuracy can coexist with zero detections."],
        ],
      },
    ],
  },
  {
    key: "mobile-development",
    title: "Android Interfaces with Kotlin and Compose",
    summary: "Describe a Compose screen from state and keep an interaction model consistent across UI components.",
    topic: "Compose interfaces and observable state",
    prerequisites: ["python"],
    specialisations: ["mobile-development"],
    resource: ["Android Basics with Compose", "https://developer.android.com/courses/android-basics-compose/course"],
    lessons: [
      {
        title: "Composables and screen structure",
        body: "A composable function describes part of an interface from its inputs. In Compose, a Column lays out children vertically and a Row lays them out horizontally. Start a hydration screen with a Column that contains a heading, total, and add button. Inside the Column, a Row can group the add button with a reset button. Use a visible label for each action, then describe how the screen changes on a narrow device.",
        questions: [
          ["Which layout stacks the heading above the total?", "Column", "Row", "A click handler", "Column positions its children vertically."],
          ["What should a stateless total display receive?", "The current count as an input", "Its own separate hidden total", "The device battery level", "The displayed result follows the count supplied by its owner."],
          ["Which button label describes its effect clearly?", "Add one glass", "Go", "Action", "The first label tells the user what value will change."],
        ],
      },
      {
        title: "State and events",
        body: "State holds values that can change, such as a count. Compose recomposes readers when the observable state they read changes. Keep a shared count with the component that owns it and pass the value down to displays. Send button events up to that owner. Trace an Add action followed by Reset and observe how a single count keeps both the text and button state consistent.",
        questions: [
          ["Where should the shared count live when two children display it?", "In a common state owner", "In unrelated counters inside each child", "In the text labels only", "A common owner supplies the same value to both children."],
          ["What should an Add button send to its state owner?", "An event requesting an increment", "A duplicate permanent count", "A copy of the whole screen", "The state owner handles the event and updates its count."],
          ["Why does a label reading observable count update after it changes?", "Compose can recompose the reader", "The button becomes a label", "The layout converts to a Row", "Compose tracks reads of observable state."],
        ],
      },
    ],
  },
  {
    key: "ui-ux-design",
    title: "Accessible Interface Design and Prototyping",
    summary: "Prototype a task flow with clear control states and check essential accessibility cues.",
    topic: "Accessible design and interaction states",
    prerequisites: ["web-foundations"],
    specialisations: ["ui-ux-design", "human-computer-interaction"],
    resource: ["W3C Digital Accessibility Foundations", "https://www.w3.org/WAI/courses/foundations-course/"],
    lessons: [
      {
        title: "Task flows and interface states",
        body: "Start by naming the user's goal, then sketch the screens and decisions that lead to it. For a room booking, show available times, the selected time, and confirmation. Add a recovery state for a slot taken before submission. Preserve the date and explain how to pick another time. A low-detail prototype makes it easy to compare several flows before committing to visual details.",
        questions: [
          ["Which screen best confirms a successful booking?", "A receipt with the room and reserved time", "The unchanged form with no status", "A generic error page", "A specific confirmation lets the user verify what happened."],
          ["What should the slot-taken state do?", "Keep the date and help the student pick another slot", "Erase all fields immediately", "Report success anyway", "Preserving valid input reduces recovery effort."],
          ["What can a low-detail clickable sketch test early?", "Whether people find and follow the booking flow", "The production database capacity", "The final font rendering on every browser", "A sketch can reveal navigation problems before implementation."],
        ],
      },
      {
        title: "Perceivable controls and feedback",
        body: "Use a visible focus indicator so keyboard users can see where they are. Combine colour with text or another visible cue to identify errors and status. Give a field a stable label and place corrective instructions near it. Walk through the booking prototype using a keyboard, then check whether the error makes sense without relying on its colour.",
        questions: [
          ["How should a required email field flag an error?", "Show a specific text error beside the field", "Only change its border colour", "Remove its label", "A text error conveys the problem independently of colour."],
          ["Which cue helps a keyboard user locate the active control?", "A visible focus indicator", "A decorative logo", "A loading animation", "The focus indicator marks the component receiving keyboard input."],
          ["Which error best supports recovery?", "Enter an address such as student@example.org", "Invalid", "Something changed", "The example tells the user what to correct."],
        ],
      },
    ],
  },
  {
    key: "web-development",
    title: "Accessible Front-End Forms",
    summary: "Structure a responsive form, validate inputs, and present accessible errors without losing valid entries.",
    topic: "Responsive forms and validation",
    prerequisites: ["web-foundations"],
    specialisations: ["web-development"],
    resource: ["MDN Curriculum for Front-End Developers", "https://developer.mozilla.org/en-US/curriculum/"],
    lessons: [
      {
        title: "Semantic form structure and layout",
        body: "Use a form with a meaningful heading and group related controls. A fieldset and legend can label a set of related radio choices, while each option retains its individual label. Design the narrow layout first so labels and fields fit at small widths, and let wider screens use more space where useful. Resize a course registration form and verify that its labels, order, and submit action remain clear.",
        questions: [
          ["Which element provides the prompt for a related group of radio choices?", "A legend inside a fieldset", "An unrelated footer", "A nearby decorative image", "The legend describes the group of options."],
          ["What should a responsive form avoid at narrow widths?", "Horizontal scrolling needed to reach fields", "A single-column layout", "Visible labels", "All controls should remain reachable within the available width."],
          ["What should remain true as the layout adapts?", "Keyboard order remains logical", "The submit button must disappear", "Field names must be shortened to one letter", "Responsive positioning should support a predictable interaction order."],
        ],
      },
      {
        title: "Validation and recovery",
        body: "Client-side checks can give early feedback. Repeat relevant checks on the server because requests can arrive without the browser UI. Return useful text errors, associate each error with its field, and preserve valid input. Test a registration request three ways: a valid address, an invalid address in the form, and a missing address sent to the server.",
        questions: [
          ["Where must the rule for rejecting a missing required email also run?", "On the server", "Only in the browser", "Only in CSS", "The server remains the authoritative validation boundary."],
          ["Which value should survive an invalid email submission?", "The valid course selection", "An invented replacement email", "The error status only", "Keeping valid values saves the user from re-entering them."],
          ["Which way properly connects the error description to the existing input?", "Reference the error element using aria-describedby", "Put the error inside an unrelated footer", "Use a red background with no message", "The association helps assistive technology present the relevant message."],
        ],
      },
    ],
  },
  {
    key: "data-science",
    title: "Data Cleaning and Grouped Analysis with pandas",
    summary: "Prepare small tabular datasets, then compute and explain group-level summaries.",
    topic: "Tabular data cleaning and aggregation",
    prerequisites: ["python", "statistics"],
    specialisations: ["data-science"],
    resource: ["pandas Getting Started Tutorials", "https://pandas.pydata.org/pandas-docs/stable/getting_started/intro_tutorials/"],
    lessons: [
      {
        title: "Rows, columns, and missing values",
        body: "A pandas DataFrame stores rows and named columns. Decide what each row represents before cleaning it. In a tutoring dataset, one row might record one session, so repeated student IDs can be valid. Inspect column types and missing values. A missing duration means the duration is unknown, whereas zero could describe a session cancelled before it started. Document which rows contribute to each calculation.",
        questions: [
          ["If one row represents one session, why might a student ID repeat?", "A student can attend multiple sessions", "Every repeat is necessarily a duplicate", "A DataFrame cannot store IDs", "Session records can share a student while describing different events."],
          ["What does a blank duration represent here?", "An unknown duration", "Always a zero-minute session", "The average duration", "Missing and recorded zero values can have different meanings."],
          ["What would you inspect before averaging a duration column?", "Its type, units, and missing values", "The title font only", "The IDs of unrelated tables only", "The values must be comparable and suitable for the calculation."],
        ],
      },
      {
        title: "Grouping and explaining results",
        body: "Group rows by the question's comparison variable, then compute the statistic within each group. For fictional tutoring rooms, North has durations 20 and 40 minutes, and South has 30, 30, and 30. The means match, while North's durations span a wider range. Report the counts, units, and handling of missing values so someone can reproduce the comparison.",
        questions: [
          ["Which field should be the grouping key for comparing tutoring rooms?", "Room", "Individual duration", "Row position", "Grouping by room creates one group per comparison category."],
          ["Which room has a wider range in the example?", "North", "South", "Their ranges are identical", "North spans 20 minutes, while South's observed durations are equal."],
          ["Which summary best describes these results?", "Both average 30 minutes, with 2 North and 3 South observations", "Every session lasts 30 minutes", "North was always longer", "The summary states the observed means and their sample sizes."],
        ],
      },
    ],
  },
  {
    key: "cloud-computing",
    title: "Cloud Service Models and Reliability",
    summary: "Compare cloud service models and reason about scaling, monitoring, and shared responsibility.",
    topic: "Cloud service models and reliability",
    prerequisites: ["web-foundations"],
    specialisations: ["cloud-computing"],
    resource: ["Microsoft Learn, Describe Cloud Concepts", "https://learn.microsoft.com/en-us/training/paths/microsoft-azure-fundamentals-describe-cloud-concepts/"],
    lessons: [
      {
        title: "Service models and ownership",
        body: "Infrastructure as a Service provides resources such as virtual machines, where the customer commonly manages the guest operating system. Platform as a Service manages more of the runtime environment so a team can focus on its application. Software as a Service supplies a finished application. Responsibility still depends on the specific service. Compare a managed app platform with a VM for a student events website.",
        questions: [
          ["Which service model commonly requires you to patch a guest OS?", "Infrastructure as a Service", "Software as a Service", "A hosted application account", "A rented virtual machine typically leaves its guest OS to the customer."],
          ["Which model best fits deploying your own web app with a provider-managed runtime?", "Platform as a Service", "Software as a Service", "Owning a physical server", "The platform manages the runtime while you deploy your application code."],
          ["Who typically decides which of your users may access a managed app?", "Your organisation", "Only the internet service provider", "The power utility", "User access is a responsibility the organisation generally retains."],
        ],
      },
      {
        title: "Scaling and reliability signals",
        body: "Horizontal scaling adds instances, while vertical scaling increases the resources of an instance. A health check lets a load balancer stop sending requests to an unhealthy instance. Monitor request latency and error rates as well as traffic. For a registration spike, compare adding a second application instance with giving the original one more memory. Check whether a shared database could still be the bottleneck.",
        questions: [
          ["What is an example of horizontal scaling?", "Adding a second app instance", "Giving one instance more RAM", "Deleting a health check", "Horizontal scaling increases the number of instances."],
          ["What should a load balancer do when one instance fails its health check?", "Route new requests to healthy instances", "Route all traffic to the unhealthy instance", "Stop measuring health", "Traffic can continue through healthy capacity."],
          ["Which signal directly shows a rise in failed requests?", "The error rate", "The colour of the dashboard", "The number of service names", "The error rate measures failures relative to traffic."],
        ],
      },
    ],
  },
  {
    key: "game-development",
    title: "2D Game Mechanics with Godot",
    summary: "Model a small 2D game with reusable scenes, input actions, and event-driven scoring.",
    topic: "Game scenes, input, and signals",
    prerequisites: ["python"],
    specialisations: ["game-development"],
    resource: ["Godot Engine Step by Step", "https://docs.godotengine.org/en/stable/getting_started/step_by_step/index.html"],
    lessons: [
      {
        title: "Nodes, scenes, and reuse",
        body: "Godot uses nodes for individual behaviours and scenes for reusable node trees. A fictional orchard game can define a reusable fruit scene containing a sprite and a collision area. Each placed fruit is an instance of that scene with its own position. Sketch a level containing the player and three fruit instances. Change the fruit scene's visual description and consider which instances should share the update.",
        questions: [
          ["How should the level reuse the same fruit behaviour in three locations?", "Place three instances of a reusable fruit scene", "Write three independent game engines", "Replace the node tree with a text label", "Scene instances share a definition while retaining individual placement."],
          ["Which property commonly differs across fruit instances in the level?", "Their position", "The definition of the reusable scene itself", "The engine's project format", "Each placement can have its own transform."],
          ["What does a collision area help detect?", "When an object enters the fruit's region", "The player's display brightness", "The workstation's disk size", "A collision region detects overlap with relevant objects."],
        ],
      },
      {
        title: "Input actions and scoring events",
        body: "Give player actions names such as move_left and map physical inputs to those actions. The movement logic can then stay the same across keyboard and controller. Use a signal from a collected fruit to notify the score owner, and disable or remove the fruit after collection. Trace what should happen if two overlap events occur before the same fruit disappears.",
        questions: [
          ["How can an arrow key and controller button use the same movement logic?", "Map both to the same input action", "Create two different scoring systems", "Read only the controller connection state", "Logical actions separate player intent from device-specific inputs."],
          ["What should notify the score owner when a fruit is collected?", "A collection signal", "The project's filename", "A title screen image", "A signal lets the fruit report the event without owning the total score."],
          ["How should one fruit avoid awarding points twice?", "Mark it collected and ignore subsequent overlaps", "Award points for every overlapping frame", "Remove the action mapping", "A collection guard binds the award to the first event."],
        ],
      },
    ],
  },
  {
    key: "cybersecurity",
    title: "Account Security and Incident Reporting",
    summary: "Apply multi-factor authentication and least privilege, then practise reporting a suspicious message.",
    topic: "Account protection and incident reporting",
    prerequisites: ["web-foundations"],
    specialisations: ["cybersecurity"],
    resource: ["FTC Cybersecurity for Small Business, Phishing", "https://consumer.ftc.gov/system/files/attachments/phishing/cybersecurity_sb_phishing.pdf"],
    lessons: [
      {
        title: "Account protection and least privilege",
        body: "A unique password reduces harm when credentials for a different service are exposed. Multi-factor authentication adds a distinct form of verification. Least privilege means granting only the access needed for a task, such as letting a library volunteer view a schedule while keeping account administration restricted. Sketch permissions for a volunteer, a staff scheduler, and an account administrator.",
        questions: [
          ["What should a volunteer receive if their task is reading a schedule?", "Read access to the schedule", "Full administration", "Permission to edit all accounts", "The role needs only the permission that supports the task."],
          ["Which combination uses two distinct authentication factors?", "A password and a registered security key", "Two passwords", "A password and another memorised PIN", "The combination uses knowledge and possession."],
          ["What does a unique password limit?", "The impact of a password leak from another service", "The need for all other account controls", "The number of legitimate users", "A leaked password from another service will differ from this account's password."],
        ],
      },
      {
        title: "Recognising and reporting suspicious messages",
        body: "An unexpected message that demands immediate sign-in or asks for a verification code deserves independent checking. Reach the service through a trusted bookmark or a known contact and report the message through the organisation's support channel. HTTPS protects a connection to a site but does not prove the site belongs to a claimed organisation. In a tabletop exercise, decide how to respond to a fake campus notice requesting a code.",
        questions: [
          ["How should you confirm an unexpected campus sign-in notice?", "Open the campus portal from a known bookmark", "Use the message's link immediately", "Send the requested code back", "An independent route avoids trusting the message's destination."],
          ["What does HTTPS alone establish about a lookalike site?", "The connection is encrypted to that site", "The site necessarily belongs to the university", "The message was approved by campus support", "Transport protection does not establish the site's claimed affiliation."],
          ["Where should a suspicious campus notice be reported?", "The organisation's known reporting channel", "The sender's reply address", "A public thread with any included secrets", "The official channel can investigate without exposing sensitive information."],
        ],
      },
    ],
  },
  {
    key: "human-computer-interaction",
    title: "Usability Testing and Research Findings",
    summary: "Run a small, consent-based usability study and turn observed behaviour into design findings.",
    topic: "Usability research and evidence",
    prerequisites: ["ui-ux-design"],
    specialisations: ["human-computer-interaction"],
    resource: ["GOV.UK Service Manual, Moderated Usability Testing", "https://www.gov.uk/service-manual/user-research/using-moderated-usability-testing"],
    lessons: [
      {
        title: "Research questions and neutral tasks",
        body: "Choose a concrete research question before conducting a usability study. For room booking, ask whether students can reserve a study room on their first visit. Give participants a goal without telling them which controls to use. Explain the study, ask for informed consent before recording, and use fictional account data. Practise writing a neutral task for reserving a room after 3 p.m.",
        questions: [
          ["Which prompt is most neutral?", "Reserve a study room after 3 p.m.", "Click the Reservations tab and press Book", "Find our easy reservation button", "The first prompt states the goal without instructing the interface path."],
          ["What should happen before recording a study session?", "Obtain informed consent", "Publish the participant's details", "Start recording while explaining the format", "Participants should understand and agree to recording first."],
          ["What should help determine participant selection?", "Who will use the service and what the study asks", "Who already knows the correct clicks", "Who helped build the prototype", "Likely users provide relevant observations for the research question."],
        ],
      },
      {
        title: "Observations, findings, and follow-up",
        body: "Record what happened during each task, including points where a participant paused, chose an incorrect route, or needed help. Keep observations separate from interpretations. If three of five participants pressed Back after choosing a time, investigate the transition and test a revision. Small usability studies can reveal problems to address. Report the observed sample and conditions rather than claiming a universal frequency.",
        questions: [
          ["Which statement is a direct observation?", "Three participants pressed Back after selecting a time", "Everyone disliked the screen", "The team chose the wrong design", "A specific recorded action can be checked against session notes."],
          ["How should you report three backtracking cases in five sessions?", "Three of five participants backtracked in this study", "Exactly 60% of all students will backtrack", "The interface will never work", "The result describes this sample and task."],
          ["What is an appropriate next step after improving the transition?", "Repeat the task with likely users and compare observed behaviour", "Treat the fix as proved without testing", "Remove the original observations", "A follow-up study checks whether the change addressed the observed difficulty."],
        ],
      },
    ],
  },
  {
    key: "theory-of-computation",
    title: "Finite Automata and Regular Languages",
    summary: "Trace deterministic finite automata and design a simple recogniser for a regular language.",
    topic: "Finite automata and regular languages",
    prerequisites: ["logic"],
    specialisations: ["theory-of-computation"],
    resource: ["MIT OpenCourseWare Theory of Computation", "https://ocw.mit.edu/courses/18-404j-theory-of-computation-fall-2020/"],
    lessons: [
      {
        title: "How a deterministic automaton reads input",
        body: "A deterministic finite automaton has a finite set of states, an alphabet, a start state, exactly one next state for each state-symbol pair, and a set of accepting states. Read one symbol at a time from the start. Accept only if the final state after the last symbol is accepting. For an even-ones recogniser over 0 and 1, start in accepting Even, let a 1 toggle parity, and let a 0 preserve it.",
        questions: [
          ["Where does input 101 finish in the even-ones recogniser?", "Even", "Odd", "A new state outside the machine", "Two ones toggle the state twice."],
          ["Why is the empty string accepted by this recogniser?", "The start state Even is accepting", "Every automaton accepts empty input", "The machine automatically reads an invisible 1", "With no symbols to read, the machine finishes in its start state."],
          ["What must a deterministic automaton specify for each state-symbol pair?", "Exactly one next state", "At least two next states", "A separate input string", "The transition function gives one result for each pair."],
        ],
      },
      {
        title: "Designing and testing a recogniser",
        body: "To recognise binary strings ending in 1, track whether the most recent symbol was 1. Use StartOrZero as a non-accepting start state and One as an accepting state. Reading 1 leads to One from either state. Reading 0 leads to StartOrZero from either state. Test the empty string, a one-symbol string, and strings that visit an accepting state before ending elsewhere.",
        questions: [
          ["Which string does the ends-in-1 recogniser reject?", "110", "01", "111", "The final zero leads to the non-accepting state."],
          ["What transition should happen when the state is One and the next symbol is 1?", "Remain in One", "Move to StartOrZero", "Halt before reading", "The most recent symbol is still one."],
          ["Why test a string like 10?", "It reaches an accepting state mid-input and still must be rejected", "It should accept before reading zero", "It is outside the binary alphabet", "Acceptance depends on the final state after all input is read."],
        ],
      },
    ],
  },
];
