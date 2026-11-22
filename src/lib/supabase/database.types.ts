export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      account_applications: {
        Row: {
          created_at: string
          id: string
          profile_id: string
          requested_role: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        Insert: {
          created_at?: string
          id?: string
          profile_id: string
          requested_role: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          profile_id?: string
          requested_role?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_applications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_attempts: {
        Row: {
          assessment_version_id: string
          attempt_number: number
          correct_count: number | null
          course_version_id: string | null
          enrollment_id: string | null
          id: string
          passed: boolean | null
          purpose: string
          question_count: number | null
          resume_position: number | null
          started_at: string
          student_id: string
          submitted_at: string | null
          updated_at: string
        }
        Insert: {
          assessment_version_id: string
          attempt_number: number
          correct_count?: number | null
          course_version_id?: string | null
          enrollment_id?: string | null
          id?: string
          passed?: boolean | null
          purpose: string
          question_count?: number | null
          resume_position?: number | null
          started_at?: string
          student_id: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          assessment_version_id?: string
          attempt_number?: number
          correct_count?: number | null
          course_version_id?: string | null
          enrollment_id?: string | null
          id?: string
          passed?: boolean | null
          purpose?: string
          question_count?: number | null
          resume_position?: number | null
          started_at?: string
          student_id?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_attempts_assessment_version_id_course_version_i_fkey"
            columns: ["assessment_version_id", "course_version_id"]
            isOneToOne: false
            referencedRelation: "assessment_versions"
            referencedColumns: ["id", "course_version_id"]
          },
          {
            foreignKeyName: "assessment_attempts_assessment_version_id_purpose_fkey"
            columns: ["assessment_version_id", "purpose"]
            isOneToOne: false
            referencedRelation: "assessment_versions"
            referencedColumns: ["id", "purpose"]
          },
          {
            foreignKeyName: "assessment_attempts_enrollment_id_student_id_course_versio_fkey"
            columns: ["enrollment_id", "student_id", "course_version_id"]
            isOneToOne: false
            referencedRelation: "enrollments"
            referencedColumns: ["id", "student_id", "course_version_id"]
          },
          {
            foreignKeyName: "assessment_attempts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_versions: {
        Row: {
          assessment_id: string
          course_id: string | null
          course_version_id: string | null
          created_at: string
          draft_revision: number
          id: string
          policy: Json | null
          published_at: string | null
          published_by: string | null
          purpose: string
          required_for_completion: boolean | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_revision: number | null
          title: string | null
          updated_at: string
          version_number: number
        }
        Insert: {
          assessment_id: string
          course_id?: string | null
          course_version_id?: string | null
          created_at?: string
          draft_revision?: number
          id?: string
          policy?: Json | null
          published_at?: string | null
          published_by?: string | null
          purpose: string
          required_for_completion?: boolean | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewed_revision?: number | null
          title?: string | null
          updated_at?: string
          version_number: number
        }
        Update: {
          assessment_id?: string
          course_id?: string | null
          course_version_id?: string | null
          created_at?: string
          draft_revision?: number
          id?: string
          policy?: Json | null
          published_at?: string | null
          published_by?: string | null
          purpose?: string
          required_for_completion?: boolean | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewed_revision?: number | null
          title?: string | null
          updated_at?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "assessment_versions_assessment_id_course_id_fkey"
            columns: ["assessment_id", "course_id"]
            isOneToOne: false
            referencedRelation: "assessments"
            referencedColumns: ["id", "course_id"]
          },
          {
            foreignKeyName: "assessment_versions_assessment_id_purpose_fkey"
            columns: ["assessment_id", "purpose"]
            isOneToOne: false
            referencedRelation: "assessments"
            referencedColumns: ["id", "purpose"]
          },
          {
            foreignKeyName: "assessment_versions_course_version_id_course_id_fkey"
            columns: ["course_version_id", "course_id"]
            isOneToOne: false
            referencedRelation: "course_versions"
            referencedColumns: ["id", "course_id"]
          },
          {
            foreignKeyName: "assessment_versions_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_versions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assessments: {
        Row: {
          author_id: string
          course_id: string | null
          created_at: string
          id: string
          purpose: string
        }
        Insert: {
          author_id: string
          course_id?: string | null
          created_at?: string
          id?: string
          purpose: string
        }
        Update: {
          author_id?: string
          course_id?: string | null
          created_at?: string
          id?: string
          purpose?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      attempt_answers: {
        Row: {
          assessment_version_id: string
          attempt_id: string
          question_id: string
          selected_option_id: string
          updated_at: string
        }
        Insert: {
          assessment_version_id: string
          attempt_id: string
          question_id: string
          selected_option_id: string
          updated_at?: string
        }
        Update: {
          assessment_version_id?: string
          attempt_id?: string
          question_id?: string
          selected_option_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attempt_answers_attempt_id_assessment_version_id_fkey"
            columns: ["attempt_id", "assessment_version_id"]
            isOneToOne: false
            referencedRelation: "assessment_attempts"
            referencedColumns: ["id", "assessment_version_id"]
          },
          {
            foreignKeyName: "attempt_answers_question_id_assessment_version_id_fkey"
            columns: ["question_id", "assessment_version_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id", "assessment_version_id"]
          },
          {
            foreignKeyName: "attempt_answers_selected_option_id_question_id_fkey"
            columns: ["selected_option_id", "question_id"]
            isOneToOne: false
            referencedRelation: "question_options"
            referencedColumns: ["id", "question_id"]
          },
        ]
      }
      attempt_topic_results: {
        Row: {
          attempt_id: string
          correct_count: number
          question_count: number
          topic_id: string
        }
        Insert: {
          attempt_id: string
          correct_count: number
          question_count: number
          topic_id: string
        }
        Update: {
          attempt_id?: string
          correct_count?: number
          question_count?: number
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attempt_topic_results_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "assessment_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attempt_topic_results_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      completion_assessment_evidence: {
        Row: {
          assessment_version_id: string
          attempt_id: string
          completion_id: string
          course_version_id: string
          enrollment_id: string
          passed: boolean | null
        }
        Insert: {
          assessment_version_id: string
          attempt_id: string
          completion_id: string
          course_version_id: string
          enrollment_id: string
          passed?: boolean | null
        }
        Update: {
          assessment_version_id?: string
          attempt_id?: string
          completion_id?: string
          course_version_id?: string
          enrollment_id?: string
          passed?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "completion_assessment_evidenc_assessment_version_id_course_fkey"
            columns: ["assessment_version_id", "course_version_id"]
            isOneToOne: false
            referencedRelation: "assessment_versions"
            referencedColumns: ["id", "course_version_id"]
          },
          {
            foreignKeyName: "completion_assessment_evidenc_attempt_id_assessment_versio_fkey"
            columns: [
              "attempt_id",
              "assessment_version_id",
              "enrollment_id",
              "passed",
            ]
            isOneToOne: false
            referencedRelation: "assessment_attempts"
            referencedColumns: [
              "id",
              "assessment_version_id",
              "enrollment_id",
              "passed",
            ]
          },
          {
            foreignKeyName: "completion_assessment_evidenc_completion_id_enrollment_id__fkey"
            columns: ["completion_id", "enrollment_id", "course_version_id"]
            isOneToOne: false
            referencedRelation: "course_completions"
            referencedColumns: ["id", "enrollment_id", "course_version_id"]
          },
        ]
      }
      course_bookmarks: {
        Row: {
          course_id: string
          created_at: string
          student_id: string
        }
        Insert: {
          course_id: string
          created_at?: string
          student_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_bookmarks_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_bookmarks_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_completions: {
        Row: {
          completed_at: string
          course_id: string
          course_version_id: string
          enrollment_id: string
          id: string
          student_id: string
        }
        Insert: {
          completed_at?: string
          course_id: string
          course_version_id: string
          enrollment_id: string
          id?: string
          student_id: string
        }
        Update: {
          completed_at?: string
          course_id?: string
          course_version_id?: string
          enrollment_id?: string
          id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_completions_enrollment_id_student_id_course_id_cour_fkey"
            columns: [
              "enrollment_id",
              "student_id",
              "course_id",
              "course_version_id",
            ]
            isOneToOne: false
            referencedRelation: "enrollments"
            referencedColumns: [
              "id",
              "student_id",
              "course_id",
              "course_version_id",
            ]
          },
        ]
      }
      course_prerequisites: {
        Row: {
          course_id: string
          course_version_id: string
          prerequisite_course_id: string
        }
        Insert: {
          course_id: string
          course_version_id: string
          prerequisite_course_id: string
        }
        Update: {
          course_id?: string
          course_version_id?: string
          prerequisite_course_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_prerequisites_course_version_id_course_id_fkey"
            columns: ["course_version_id", "course_id"]
            isOneToOne: false
            referencedRelation: "course_versions"
            referencedColumns: ["id", "course_id"]
          },
          {
            foreignKeyName: "course_prerequisites_prerequisite_course_id_fkey"
            columns: ["prerequisite_course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_specialisations: {
        Row: {
          course_id: string
          specialisation_id: string
        }
        Insert: {
          course_id: string
          specialisation_id: string
        }
        Update: {
          course_id?: string
          specialisation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_specialisations_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_specialisations_specialisation_id_fkey"
            columns: ["specialisation_id"]
            isOneToOne: false
            referencedRelation: "specialisations"
            referencedColumns: ["id"]
          },
        ]
      }
      course_version_topics: {
        Row: {
          course_version_id: string
          topic_id: string
        }
        Insert: {
          course_version_id: string
          topic_id: string
        }
        Update: {
          course_version_id?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_version_topics_course_version_id_fkey"
            columns: ["course_version_id"]
            isOneToOne: false
            referencedRelation: "course_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_version_topics_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      course_versions: {
        Row: {
          completion_policy: Json | null
          course_id: string
          created_at: string
          draft_revision: number
          format: string
          id: string
          published_at: string | null
          published_by: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_revision: number | null
          summary: string | null
          title: string | null
          updated_at: string
          version_number: number
        }
        Insert: {
          completion_policy?: Json | null
          course_id: string
          created_at?: string
          draft_revision?: number
          format?: string
          id?: string
          published_at?: string | null
          published_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewed_revision?: number | null
          summary?: string | null
          title?: string | null
          updated_at?: string
          version_number: number
        }
        Update: {
          completion_policy?: Json | null
          course_id?: string
          created_at?: string
          draft_revision?: number
          format?: string
          id?: string
          published_at?: string | null
          published_by?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewed_revision?: number | null
          summary?: string | null
          title?: string | null
          updated_at?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "course_versions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_versions_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_versions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          availability: string
          created_at: string
          current_published_version_id: string | null
          id: string
          moderated_at: string | null
          moderated_by: string | null
          moderation_reason: string | null
          professor_id: string
          updated_at: string
        }
        Insert: {
          availability?: string
          created_at?: string
          current_published_version_id?: string | null
          id?: string
          moderated_at?: string | null
          moderated_by?: string | null
          moderation_reason?: string | null
          professor_id: string
          updated_at?: string
        }
        Update: {
          availability?: string
          created_at?: string
          current_published_version_id?: string | null
          id?: string
          moderated_at?: string | null
          moderated_by?: string | null
          moderation_reason?: string | null
          professor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "courses_current_version_fkey"
            columns: ["current_published_version_id", "id"]
            isOneToOne: false
            referencedRelation: "course_versions"
            referencedColumns: ["id", "course_id"]
          },
          {
            foreignKeyName: "courses_moderated_by_fkey"
            columns: ["moderated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "courses_professor_id_fkey"
            columns: ["professor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_course_specialisations: {
        Row: {
          course_version_id: string
          specialisation_id: string
        }
        Insert: {
          course_version_id: string
          specialisation_id: string
        }
        Update: {
          course_version_id?: string
          specialisation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_course_specialisations_course_version_id_fkey"
            columns: ["course_version_id"]
            isOneToOne: false
            referencedRelation: "course_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_course_specialisations_specialisation_id_fkey"
            columns: ["specialisation_id"]
            isOneToOne: false
            referencedRelation: "specialisations"
            referencedColumns: ["id"]
          },
        ]
      }
      enrollments: {
        Row: {
          course_id: string
          course_version_id: string
          enrolled_at: string
          id: string
          student_id: string
        }
        Insert: {
          course_id: string
          course_version_id: string
          enrolled_at?: string
          id?: string
          student_id: string
        }
        Update: {
          course_id?: string
          course_version_id?: string
          enrolled_at?: string
          id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_course_version_id_course_id_fkey"
            columns: ["course_version_id", "course_id"]
            isOneToOne: false
            referencedRelation: "course_versions"
            referencedColumns: ["id", "course_id"]
          },
          {
            foreignKeyName: "enrollments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_progress: {
        Row: {
          confirmed_at: string
          course_version_id: string
          enrollment_id: string
          lesson_id: string
        }
        Insert: {
          confirmed_at?: string
          course_version_id: string
          enrollment_id: string
          lesson_id: string
        }
        Update: {
          confirmed_at?: string
          course_version_id?: string
          enrollment_id?: string
          lesson_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_progress_enrollment_id_course_version_id_fkey"
            columns: ["enrollment_id", "course_version_id"]
            isOneToOne: false
            referencedRelation: "enrollments"
            referencedColumns: ["id", "course_version_id"]
          },
          {
            foreignKeyName: "lesson_progress_lesson_id_course_version_id_fkey"
            columns: ["lesson_id", "course_version_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "course_version_id"]
          },
        ]
      }
      lessons: {
        Row: {
          body_markdown: string | null
          course_version_id: string
          id: string
          position: number
          required_for_completion: boolean | null
          title: string | null
        }
        Insert: {
          body_markdown?: string | null
          course_version_id: string
          id?: string
          position: number
          required_for_completion?: boolean | null
          title?: string | null
        }
        Update: {
          body_markdown?: string | null
          course_version_id?: string
          id?: string
          position?: number
          required_for_completion?: boolean | null
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lessons_course_version_id_fkey"
            columns: ["course_version_id"]
            isOneToOne: false
            referencedRelation: "course_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          full_name: string
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      question_lesson_refs: {
        Row: {
          assessment_version_id: string
          course_version_id: string
          lesson_id: string
          question_id: string
        }
        Insert: {
          assessment_version_id: string
          course_version_id: string
          lesson_id: string
          question_id: string
        }
        Update: {
          assessment_version_id?: string
          course_version_id?: string
          lesson_id?: string
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_lesson_refs_assessment_version_id_course_version__fkey"
            columns: ["assessment_version_id", "course_version_id"]
            isOneToOne: false
            referencedRelation: "assessment_versions"
            referencedColumns: ["id", "course_version_id"]
          },
          {
            foreignKeyName: "question_lesson_refs_lesson_id_course_version_id_fkey"
            columns: ["lesson_id", "course_version_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "course_version_id"]
          },
          {
            foreignKeyName: "question_lesson_refs_question_id_assessment_version_id_fkey"
            columns: ["question_id", "assessment_version_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id", "assessment_version_id"]
          },
        ]
      }
      question_options: {
        Row: {
          id: string
          position: number
          question_id: string
          text: string
        }
        Insert: {
          id?: string
          position: number
          question_id: string
          text: string
        }
        Update: {
          id?: string
          position?: number
          question_id?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_options_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_topics: {
        Row: {
          question_id: string
          topic_id: string
        }
        Insert: {
          question_id: string
          topic_id: string
        }
        Update: {
          question_id?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_topics_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_topics_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          assessment_version_id: string
          id: string
          position: number
          prompt: string | null
          type: string | null
        }
        Insert: {
          assessment_version_id: string
          id?: string
          position: number
          prompt?: string | null
          type?: string | null
        }
        Update: {
          assessment_version_id?: string
          id?: string
          position?: number
          prompt?: string | null
          type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "questions_assessment_version_id_fkey"
            columns: ["assessment_version_id"]
            isOneToOne: false
            referencedRelation: "assessment_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      specialisations: {
        Row: {
          id: string
          name: string
          slug: string
        }
        Insert: {
          id?: string
          name: string
          slug: string
        }
        Update: {
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      topics: {
        Row: {
          id: string
          name: string
          slug: string
        }
        Insert: {
          id?: string
          name: string
          slug: string
        }
        Update: {
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
    }
    Views: {
      completion_badges: {
        Row: {
          completed_at: string | null
          completion_id: string | null
          course_id: string | null
          course_version_id: string | null
          student_id: string | null
          title: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      administrator_setup_status: {
        Args: { target_id: string }
        Returns: string
      }
      applicant_rejection_reason: { Args: never; Returns: string }
      assessment_author_keys: {
        Args: { p_version_id: string }
        Returns: {
          correct_option_id: string
          explanation: string
          question_id: string
        }[]
      }
      assessment_feedback: {
        Args: { p_attempt_id: string }
        Returns: {
          correct_option_id: string
          correct_option_text: string
          explanation: string
          prompt: string
          question_id: string
          selected_option_text: string
        }[]
      }
      assign_administrator: {
        Args: {
          assignment_reason: string
          expected_email: string
          full_name: string
          setup_authorization_id: string
          setup_session_id: string
          target_id: string
          verified_factor_id: string
        }
        Returns: string
      }
      authorize_administrator_setup: {
        Args: { assignment_reason: string; target_id: string }
        Returns: Json
      }
      claim_password_recovery: {
        Args: { target_form_id: string; target_handle_digest: string }
        Returns: boolean
      }
      confirm_lesson: {
        Args: { p_enrollment_id: string; p_lesson_id: string }
        Returns: {
          confirmed_at: string
          course_version_id: string
          enrollment_id: string
          lesson_id: string
        }
        SetofOptions: {
          from: "*"
          to: "lesson_progress"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_assessment_draft: {
        Args: { p_course_version_id: string; p_expected_revision: number }
        Returns: {
          assessment_id: string
          course_id: string | null
          course_version_id: string | null
          created_at: string
          draft_revision: number
          id: string
          policy: Json | null
          published_at: string | null
          published_by: string | null
          purpose: string
          required_for_completion: boolean | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_revision: number | null
          title: string | null
          updated_at: string
          version_number: number
        }
        SetofOptions: {
          from: "*"
          to: "assessment_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_course_draft: {
        Args: { p_title: string }
        Returns: {
          completion_policy: Json | null
          course_id: string
          created_at: string
          draft_revision: number
          format: string
          id: string
          published_at: string | null
          published_by: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_revision: number | null
          summary: string | null
          title: string | null
          updated_at: string
          version_number: number
        }
        SetofOptions: {
          from: "*"
          to: "course_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_diagnostic_draft: {
        Args: never
        Returns: {
          assessment_id: string
          course_id: string | null
          course_version_id: string | null
          created_at: string
          draft_revision: number
          id: string
          policy: Json | null
          published_at: string | null
          published_by: string | null
          purpose: string
          required_for_completion: boolean | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_revision: number | null
          title: string | null
          updated_at: string
          version_number: number
        }
        SetofOptions: {
          from: "*"
          to: "assessment_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      current_access_role: { Args: never; Returns: string }
      current_administrator_factor: { Args: never; Returns: string }
      current_auth_session_is_live: { Args: never; Returns: boolean }
      delete_assessment_draft: {
        Args: { p_expected_revision: number; p_version_id: string }
        Returns: string
      }
      delete_course_draft: {
        Args: {
          p_expected_assessment_revisions: Json
          p_expected_revision: number
          p_version_id: string
        }
        Returns: string
      }
      diagnostic_topics: {
        Args: { p_version_id: string }
        Returns: {
          name: string
          topic_id: string
        }[]
      }
      enroll_in_course: {
        Args: { p_course_id: string; p_expected_version_id?: string }
        Returns: {
          course_id: string
          course_version_id: string
          enrolled_at: string
          id: string
          student_id: string
        }
        SetofOptions: {
          from: "*"
          to: "enrollments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      finalize_assessment_attempt: {
        Args: { p_attempt_id: string }
        Returns: {
          assessment_version_id: string
          attempt_number: number
          correct_count: number | null
          course_version_id: string | null
          enrollment_id: string | null
          id: string
          passed: boolean | null
          purpose: string
          question_count: number | null
          resume_position: number | null
          started_at: string
          student_id: string
          submitted_at: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "assessment_attempts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      navigate_assessment_attempt: {
        Args: {
          p_attempt_id: string
          p_destination_question_id?: string
          p_question_id?: string
          p_selected_option_id?: string
        }
        Returns: string
      }
      professor_course_roster: {
        Args: { p_course_id: string }
        Returns: {
          confirmed_lessons: number
          enrollment_id: string
          full_name: string
          passed_assessments: number
          required_assessments: number
          required_lessons: number
          status: string
          version_number: number
        }[]
      }
      publish_course: {
        Args: {
          p_expected_assessment_revisions: Json
          p_expected_revision: number
          p_version_id: string
        }
        Returns: {
          completion_policy: Json | null
          course_id: string
          created_at: string
          draft_revision: number
          format: string
          id: string
          published_at: string | null
          published_by: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_revision: number | null
          summary: string | null
          title: string | null
          updated_at: string
          version_number: number
        }
        SetofOptions: {
          from: "*"
          to: "course_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      publish_diagnostic: {
        Args: { p_expected_revision: number; p_version_id: string }
        Returns: {
          assessment_id: string
          course_id: string | null
          course_version_id: string | null
          created_at: string
          draft_revision: number
          id: string
          policy: Json | null
          published_at: string | null
          published_by: string | null
          purpose: string
          required_for_completion: boolean | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_revision: number | null
          title: string | null
          updated_at: string
          version_number: number
        }
        SetofOptions: {
          from: "*"
          to: "assessment_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      published_course_catalogue: {
        Args: never
        Returns: {
          course_id: string
          course_version_id: string
          title: string
        }[]
      }
      read_password_recovery: {
        Args: { target_handle_digest: string }
        Returns: {
          expires_at: string
          form_id: string
          sealed_session: string
        }[]
      }
      review_application_decision: {
        Args: {
          application_id: string
          decision: string
          decision_reason: string
        }
        Returns: Json
      }
      review_application_rejection_reason: {
        Args: { target_application_id: string }
        Returns: string
      }
      review_applications: {
        Args: { application_id?: string; page_offset?: number }
        Returns: {
          created_at: string
          email: string
          full_name: string
          id: string
          requested_role: string
          status: string
        }[]
      }
      review_assessment_draft: {
        Args: { p_expected_revision: number; p_version_id: string }
        Returns: {
          assessment_id: string
          course_id: string | null
          course_version_id: string | null
          created_at: string
          draft_revision: number
          id: string
          policy: Json | null
          published_at: string | null
          published_by: string | null
          purpose: string
          required_for_completion: boolean | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_revision: number | null
          title: string | null
          updated_at: string
          version_number: number
        }
        SetofOptions: {
          from: "*"
          to: "assessment_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_course_draft: {
        Args: { p_expected_revision: number; p_version_id: string }
        Returns: {
          completion_policy: Json | null
          course_id: string
          created_at: string
          draft_revision: number
          format: string
          id: string
          published_at: string | null
          published_by: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_revision: number | null
          summary: string | null
          title: string | null
          updated_at: string
          version_number: number
        }
        SetofOptions: {
          from: "*"
          to: "course_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      revise_course: {
        Args: { p_course_id: string; p_expected_published_version_id: string }
        Returns: {
          completion_policy: Json | null
          course_id: string
          created_at: string
          draft_revision: number
          format: string
          id: string
          published_at: string | null
          published_by: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_revision: number | null
          summary: string | null
          title: string | null
          updated_at: string
          version_number: number
        }
        SetofOptions: {
          from: "*"
          to: "course_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_assessment_draft: {
        Args: {
          p_changes: Json
          p_expected_revision: number
          p_version_id: string
        }
        Returns: {
          assessment_id: string
          course_id: string | null
          course_version_id: string | null
          created_at: string
          draft_revision: number
          id: string
          policy: Json | null
          published_at: string | null
          published_by: string | null
          purpose: string
          required_for_completion: boolean | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_revision: number | null
          title: string | null
          updated_at: string
          version_number: number
        }
        SetofOptions: {
          from: "*"
          to: "assessment_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_attempt_answer: {
        Args: {
          p_attempt_id: string
          p_question_id: string
          p_selected_option_id: string
        }
        Returns: string
      }
      save_course_draft: {
        Args: {
          p_changes: Json
          p_expected_revision: number
          p_version_id: string
        }
        Returns: {
          completion_policy: Json | null
          course_id: string
          created_at: string
          draft_revision: number
          format: string
          id: string
          published_at: string | null
          published_by: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_revision: number | null
          summary: string | null
          title: string | null
          updated_at: string
          version_number: number
        }
        SetofOptions: {
          from: "*"
          to: "course_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_course_bookmark: {
        Args: { p_course_id: string; p_saved: boolean }
        Returns: boolean
      }
      sign_in_access_state: { Args: never; Returns: string }
      start_assessment_attempt: {
        Args: { p_enrollment_id?: string; p_version_id: string }
        Returns: {
          assessment_version_id: string
          attempt_number: number
          correct_count: number | null
          course_version_id: string | null
          enrollment_id: string | null
          id: string
          passed: boolean | null
          purpose: string
          question_count: number | null
          resume_position: number | null
          started_at: string
          student_id: string
          submitted_at: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "assessment_attempts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      store_password_recovery: {
        Args: {
          target_form_id: string
          target_handle_digest: string
          target_sealed_session: string
          target_token_fingerprint: string
        }
        Returns: string
      }
      verify_course_completion: {
        Args: { p_enrollment_id: string }
        Returns: {
          completed_at: string
          course_id: string
          course_version_id: string
          enrollment_id: string
          id: string
          student_id: string
        }
        SetofOptions: {
          from: "*"
          to: "course_completions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
