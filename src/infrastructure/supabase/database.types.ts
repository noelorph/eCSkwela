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
        ComputedFields: never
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
          answer_revision: number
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
        ComputedFields: never
        Insert: {
          answer_revision?: number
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
          answer_revision?: number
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
        ComputedFields: never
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
          diagnostic_start_enabled: boolean
          id: string
          purpose: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          course_id?: string | null
          created_at?: string
          diagnostic_start_enabled?: boolean
          id?: string
          purpose: string
        }
        Update: {
          author_id?: string
          course_id?: string | null
          created_at?: string
          diagnostic_start_enabled?: boolean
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
        Insert: {
          assessment_version_id: string
          attempt_id: string
          completion_id: string
          course_version_id: string
          enrollment_id: string
          passed?: never
        }
        Update: {
          assessment_version_id?: string
          attempt_id?: string
          completion_id?: string
          course_version_id?: string
          enrollment_id?: string
          passed?: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
      extraction_runs: {
        Row: {
          additions: NonNullable<Json>
          confirmed_at: string | null
          confirmed_by: string | null
          confirmed_revision: number | null
          corrected_text: NonNullable<Json>
          extractor_version: string
          finished_at: string
          generation_draft_revision: number | null
          id: string
          job_id: string
          outcome: string
          review_revision: number
          source_file_id: string
          started_at: string
          warnings: string[]
        }
        ComputedFields: never
        Insert: {
          additions?: NonNullable<Json>
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_revision?: number | null
          corrected_text?: NonNullable<Json>
          extractor_version: string
          finished_at: string
          generation_draft_revision?: number | null
          id?: string
          job_id: string
          outcome: string
          review_revision?: number
          source_file_id: string
          started_at: string
          warnings?: string[]
        }
        Update: {
          additions?: NonNullable<Json>
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_revision?: number | null
          corrected_text?: NonNullable<Json>
          extractor_version?: string
          finished_at?: string
          generation_draft_revision?: number | null
          id?: string
          job_id?: string
          outcome?: string
          review_revision?: number
          source_file_id?: string
          started_at?: string
          warnings?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "extraction_runs_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extraction_runs_job_id_source_file_id_fkey"
            columns: ["job_id", "source_file_id"]
            isOneToOne: false
            referencedRelation: "processing_jobs"
            referencedColumns: ["id", "source_file_id"]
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
        ComputedFields: never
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
      lesson_source_refs: {
        Row: {
          confirmed_at: string
          confirmed_by: string
          confirmed_text: string
          course_version_id: string
          lesson_id: string
          source_review_revision: number
          source_segment_id: string
        }
        ComputedFields: never
        Insert: {
          confirmed_at: string
          confirmed_by: string
          confirmed_text: string
          course_version_id: string
          lesson_id: string
          source_review_revision: number
          source_segment_id: string
        }
        Update: {
          confirmed_at?: string
          confirmed_by?: string
          confirmed_text?: string
          course_version_id?: string
          lesson_id?: string
          source_review_revision?: number
          source_segment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_source_refs_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_source_refs_lesson_id_course_version_id_fkey"
            columns: ["lesson_id", "course_version_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "course_version_id"]
          },
          {
            foreignKeyName: "lesson_source_refs_source_segment_id_fkey"
            columns: ["source_segment_id"]
            isOneToOne: false
            referencedRelation: "source_segments"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          body_markdown: string | null
          caption_file_id: string | null
          course_version_id: string
          id: string
          position: number
          required_for_completion: boolean | null
          title: string | null
          transcript_markdown: string | null
          video_file_id: string | null
        }
        ComputedFields: never
        Insert: {
          body_markdown?: string | null
          caption_file_id?: string | null
          course_version_id: string
          id?: string
          position: number
          required_for_completion?: boolean | null
          title?: string | null
          transcript_markdown?: string | null
          video_file_id?: string | null
        }
        Update: {
          body_markdown?: string | null
          caption_file_id?: string | null
          course_version_id?: string
          id?: string
          position?: number
          required_for_completion?: boolean | null
          title?: string | null
          transcript_markdown?: string | null
          video_file_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lessons_caption_file_id_fkey"
            columns: ["caption_file_id"]
            isOneToOne: false
            referencedRelation: "source_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_course_version_id_fkey"
            columns: ["course_version_id"]
            isOneToOne: false
            referencedRelation: "course_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_video_file_id_fkey"
            columns: ["video_file_id"]
            isOneToOne: false
            referencedRelation: "source_files"
            referencedColumns: ["id"]
          },
        ]
      }
      processing_jobs: {
        Row: {
          accepted_at: string
          active_time: string
          ai_budget_id: string | null
          ai_phase: string | null
          claim_expires_at: string | null
          deadline_at: string
          execution_started_at: string | null
          execution_token: string | null
          failure_code: string | null
          finished_at: string | null
          id: string
          input_draft_revision: number | null
          kind: string
          live_target_version_id: string | null
          non_ai_retry_count: number
          owner_id: string
          queue_message_id: number | null
          request_key: string
          retry_of_job_id: string | null
          source_file_id: string | null
          source_kind: string | null
          started_at: string | null
          state: string
          target_version_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at: string
          active_time?: string
          ai_budget_id?: string | null
          ai_phase?: string | null
          claim_expires_at?: string | null
          deadline_at: string
          execution_started_at?: string | null
          execution_token?: string | null
          failure_code?: string | null
          finished_at?: string | null
          id?: string
          input_draft_revision?: number | null
          kind?: string
          live_target_version_id?: string | null
          non_ai_retry_count?: number
          owner_id: string
          queue_message_id?: number | null
          request_key: string
          retry_of_job_id?: string | null
          source_file_id?: string | null
          source_kind?: never
          started_at?: string | null
          state?: string
          target_version_id: string
        }
        Update: {
          accepted_at?: string
          active_time?: string
          ai_budget_id?: string | null
          ai_phase?: string | null
          claim_expires_at?: string | null
          deadline_at?: string
          execution_started_at?: string | null
          execution_token?: string | null
          failure_code?: string | null
          finished_at?: string | null
          id?: string
          input_draft_revision?: number | null
          kind?: string
          live_target_version_id?: string | null
          non_ai_retry_count?: number
          owner_id?: string
          queue_message_id?: number | null
          request_key?: string
          retry_of_job_id?: string | null
          source_file_id?: string | null
          source_kind?: never
          started_at?: string | null
          state?: string
          target_version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "processing_job_retry_lineage"
            columns: [
              "retry_of_job_id",
              "owner_id",
              "kind",
              "target_version_id",
            ]
            isOneToOne: false
            referencedRelation: "processing_jobs"
            referencedColumns: ["id", "owner_id", "kind", "target_version_id"]
          },
          {
            foreignKeyName: "processing_jobs_live_target_version_id_fkey"
            columns: ["live_target_version_id"]
            isOneToOne: false
            referencedRelation: "course_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "processing_jobs_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "processing_jobs_retry_of_job_id_owner_id_kind_source_file__fkey"
            columns: [
              "retry_of_job_id",
              "owner_id",
              "kind",
              "source_file_id",
              "target_version_id",
            ]
            isOneToOne: false
            referencedRelation: "processing_jobs"
            referencedColumns: [
              "id",
              "owner_id",
              "kind",
              "source_file_id",
              "target_version_id",
            ]
          },
          {
            foreignKeyName: "processing_jobs_source_file_id_owner_id_source_kind_fkey"
            columns: ["source_file_id", "owner_id", "source_kind"]
            isOneToOne: false
            referencedRelation: "source_files"
            referencedColumns: ["id", "owner_id", "kind"]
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
      source_files: {
        Row: {
          bucket_id: string
          byte_size: number
          created_at: string
          id: string
          kind: string
          media_type: string
          media_version_id: string | null
          object_key: string
          original_filename: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          bucket_id?: string
          byte_size: number
          created_at?: string
          id: string
          kind: string
          media_type: string
          media_version_id?: string | null
          object_key: string
          original_filename: string
          owner_id: string
        }
        Update: {
          bucket_id?: string
          byte_size?: number
          created_at?: string
          id?: string
          kind?: string
          media_type?: string
          media_version_id?: string | null
          object_key?: string
          original_filename?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "source_files_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      source_segments: {
        Row: {
          extraction_run_id: string
          id: string
          method: string
          page_number: number | null
          position: number
          slide_number: number | null
          text: string
          warnings: string[]
        }
        ComputedFields: never
        Insert: {
          extraction_run_id: string
          id?: string
          method: string
          page_number?: number | null
          position: number
          slide_number?: number | null
          text: string
          warnings?: string[]
        }
        Update: {
          extraction_run_id?: string
          id?: string
          method?: string
          page_number?: number | null
          position?: number
          slide_number?: number | null
          text?: string
          warnings?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "source_segments_extraction_run_id_fkey"
            columns: ["extraction_run_id"]
            isOneToOne: false
            referencedRelation: "extraction_runs"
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
        ComputedFields: never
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
      student_claimed_skills: {
        Row: {
          id: string
          student_id: string
          text: string
          topic_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          student_id?: string
          text: string
          topic_id?: string | null
          updated_at?: string
        }
        Update: {
          id?: string
          student_id?: string
          text?: string
          topic_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_claimed_skills_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_claimed_skills_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      student_interests: {
        Row: {
          id: string
          student_id: string
          text: string
          topic_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          student_id?: string
          text: string
          topic_id?: string | null
          updated_at?: string
        }
        Update: {
          id?: string
          student_id?: string
          text?: string
          topic_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_interests_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_interests_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      topics: {
        Row: {
          id: string
          name: string
          slug: string
        }
        ComputedFields: never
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
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      administrator_setup_status: {
        Args: { target_id: string }
        Returns: string
      }
      admit_course_generation: {
        Args: {
          p_additions: Json
          p_corrections: Json
          p_draft_revision: number
          p_preference_revision: number
          p_request_key: string
          p_review_revision: number
          p_run_id: string
          p_version_id: string
        }
        Returns: Json
      }
      applicant_rejection_reason: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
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
          full_name: Json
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
      authorized_lesson_media: {
        Args: {
          p_enrollment_id?: string
          p_file_id: string
          p_lesson_id: string
        }
        Returns: Json
      }
      authorized_source_file: {
        Args: { p_file_id: string; p_lesson_id?: string }
        Returns: Json
      }
      begin_course_file_upload: {
        Args: {
          p_byte_size: number
          p_content_sha256: string
          p_kind: string
          p_media_type: string
          p_original_filename: string
          p_owner_id: string
          p_session_id: string
          p_version_id: string
        }
        Returns: {
          committed: boolean
          file_id: string
          object_key: string
        }[]
      }
      claim_course_generation: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      claim_expired_course_file_uploads: {
        Args: Record<PropertyKey, never>
        Returns: {
          object_key: string
        }[]
      }
      claim_extraction_job: {
        Args: Record<PropertyKey, never>
        Returns: {
          accepted_at: string
          active_time: string
          ai_budget_id: string | null
          ai_phase: string | null
          claim_expires_at: string | null
          deadline_at: string
          execution_started_at: string | null
          execution_token: string | null
          failure_code: string | null
          finished_at: string | null
          id: string
          input_draft_revision: number | null
          kind: string
          live_target_version_id: string | null
          non_ai_retry_count: number
          owner_id: string
          queue_message_id: number | null
          request_key: string
          retry_of_job_id: string | null
          source_file_id: string | null
          source_kind: string | null
          started_at: string | null
          state: string
          target_version_id: string
        }
        SetofOptions: {
          from: "*"
          to: "processing_jobs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_paid_job: {
        Args: { p_job_id: string }
        Returns: {
          accepted_at: string
          active_time: string
          ai_budget_id: string | null
          ai_phase: string | null
          claim_expires_at: string | null
          deadline_at: string
          execution_started_at: string | null
          execution_token: string | null
          failure_code: string | null
          finished_at: string | null
          id: string
          input_draft_revision: number | null
          kind: string
          live_target_version_id: string | null
          non_ai_retry_count: number
          owner_id: string
          queue_message_id: number | null
          request_key: string
          retry_of_job_id: string | null
          source_file_id: string | null
          source_kind: string | null
          started_at: string | null
          state: string
          target_version_id: string
        }
        SetofOptions: {
          from: "*"
          to: "processing_jobs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_password_recovery: {
        Args: { target_form_id: string; target_handle_digest: string }
        Returns: boolean
      }
      claim_recommendation_job: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      confirm_extraction_for_generation: {
        Args: {
          p_additions?: Json
          p_corrected_text?: Json
          p_expected_draft_revision: number
          p_expected_review_revision: number
          p_run_id: string
        }
        Returns: Json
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
      confirmed_generation_source: {
        Args: {
          p_expected_draft_revision: number
          p_expected_review_revision: number
          p_run_id: string
        }
        Returns: Json
      }
      course_generation_chat: {
        Args: {
          p_message?: string
          p_request_key?: string
          p_revision?: number
          p_version_id: string
        }
        Returns: Json
      }
      course_generation_status: {
        Args: { p_version_id: string }
        Returns: Json
      }
      course_revision_operation: {
        Args: { p_claims: Json; p_operation: Json; p_version: string }
        Returns: Json
      }
      create_assessment_draft: {
        Args: {
          p_course_version_id: string
          p_expected_revision: number
          p_request_key: string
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
      create_course_draft:
        | {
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
        | {
            Args: { p_format: string; p_title: string }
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
        | {
            Args: { p_format: string; p_request_key: string; p_title: string }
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
        Args: Record<PropertyKey, never>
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
      current_access_role: { Args: Record<PropertyKey, never>; Returns: string }
      current_administrator_factor: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_application_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          approved_role: string
          rejection_reason: string
          requested_role: string
          status: string
        }[]
      }
      current_auth_session_is_live: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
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
      extraction_job_status: {
        Args: { p_cancel?: boolean; p_job_id?: string; p_version_id?: string }
        Returns: Json
      }
      finalize_assessment_attempt: {
        Args: { p_attempt_id: string; p_expected_answer_revision: number }
        Returns: {
          answer_revision: number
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
      finalize_lesson_media: {
        Args: {
          p_byte_size: number
          p_id: string
          p_kind: string
          p_media_type: string
          p_object_key: string
          p_original_filename: string
          p_owner_id: string
          p_session_id: string
          p_version_id: string
        }
        Returns: string
      }
      finalize_source_file: {
        Args: {
          p_byte_size: number
          p_id: string
          p_kind: string
          p_media_type: string
          p_original_filename: string
          p_owner_id: string
          p_session_id: string
          p_version_id: string
        }
        Returns: string
      }
      finish_course_generation: {
        Args: {
          p_changes?: Json
          p_failure?: string
          p_job_id: string
          p_token: string
        }
        Returns: boolean
      }
      finish_recommendation_job: {
        Args: { p_claim_token: string; p_job_id: string; p_outcome: Json }
        Returns: boolean
      }
      list_path_conversations: {
        Args: { p_session_id: string; p_student_id: string }
        Returns: Json
      }
      navigate_assessment_attempt: {
        Args: {
          p_attempt_id: string
          p_destination_question_id?: string
          p_expected_answer_revision: number
          p_question_id?: string
          p_selected_option_id?: string
        }
        Returns: string
      }
      operate_ai_spending: {
        Args: {
          p_action: string
          p_amount?: string
          p_evidence?: string
          p_job_id?: string
        }
        Returns: Json
      }
      operate_path_workspace: {
        Args: {
          p_input: Json
          p_operation: string
          p_session_id: string
          p_student_id: string
        }
        Returns: Json
      }
      owned_course_generation_citations: {
        Args: { p_version_id: string }
        Returns: Json
      }
      owned_lesson_sources: { Args: { p_version_id: string }; Returns: Json }
      prepare_course_generation: {
        Args: { p_job_id: string; p_token: string }
        Returns: Json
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
      professor_course_roster_snapshot: {
        Args: { p_course_id: string }
        Returns: Json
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
        Args: Record<PropertyKey, never>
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
      read_recommendation_evidence: {
        Args: { p_session_id: string; p_student_id: string }
        Returns: Json
      }
      renew_course_generation: {
        Args: { p_job_id: string; p_token: string }
        Returns: boolean
      }
      renew_recommendation_job: {
        Args: { p_claim_token: string; p_job_id: string }
        Returns: boolean
      }
      reserve_ai_dispatch: {
        Args: {
          p_claim_token: string
          p_digest: string
          p_input: number
          p_job_id: string
          p_mode: string
          p_output: number
          p_pricing: Json
        }
        Returns: string
      }
      reserve_course_generation: {
        Args: {
          p_claim_token: string
          p_digest: string
          p_input: number
          p_job_id: string
          p_mode: string
          p_output: number
          p_pricing: Json
        }
        Returns: string
      }
      reserve_recommendation_dispatch: {
        Args: {
          p_claim_token: string
          p_digest: string
          p_input: number
          p_job_id: string
          p_mode: string
          p_output: number
          p_pricing: Json
        }
        Returns: string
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
      review_extraction: {
        Args: {
          p_confirm?: boolean
          p_corrected_text?: Json
          p_expected_draft_revision?: number
          p_expected_review_revision?: number
          p_run_id: string
        }
        Returns: Json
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
          p_expected_answer_revision: number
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
      save_course_workspace: {
        Args: { p_request_key: string; p_workspace: Json }
        Returns: Json
      }
      save_extraction_review: {
        Args: {
          p_additions: Json
          p_corrected_text: Json
          p_expected_draft_revision: number
          p_expected_review_revision: number
          p_run_id: string
        }
        Returns: Json
      }
      set_course_bookmark: {
        Args: { p_course_id: string; p_saved: boolean }
        Returns: boolean
      }
      settle_ai_dispatch: {
        Args: {
          p_cached_input?: number
          p_input: number
          p_job_id: string
          p_output: number
        }
        Returns: undefined
      }
      settle_live_ai_dispatch: {
        Args: {
          p_cache_write: number
          p_cached_input: number
          p_input: number
          p_job_id: string
          p_output: number
          p_provider_request_id?: string
          p_provider_response_id?: string
          p_reasoning?: number
        }
        Returns: undefined
      }
      sign_in_access_state: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      start_assessment_attempt: {
        Args: { p_enrollment_id?: string; p_version_id: string }
        Returns: {
          answer_revision: number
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
      start_extraction: {
        Args: {
          p_expected_revision: number
          p_request_key: string
          p_retry_of_job_id?: string
          p_source_file_id: string
          p_version_id: string
        }
        Returns: string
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
      student_diagnostic_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          question_count: number
          topics: Json
        }[]
      }
      suspend_ai_dispatch_for_credits: {
        Args: { p_job_id: string }
        Returns: undefined
      }
      transition_extraction_job: {
        Args: {
          p_execution_token: string
          p_extractor_version?: string
          p_failure_code?: string
          p_job_id: string
          p_outcome?: string
          p_segments?: Json
          p_warnings?: string[]
        }
        Returns: boolean
      }
      transition_paid_job: {
        Args: {
          p_claim_token: string
          p_failure: string
          p_job_id: string
          p_outcome: string
        }
        Returns: boolean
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
