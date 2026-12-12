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
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      active_team: {
        Row: {
          set_at: string
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          set_at?: string
          team_id: string
          user_id: string
        }
        Update: {
          set_at?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "active_team_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
        ]
      }
      announcement: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          team_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcement_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
        ]
      }
      common_fine: {
        Row: {
          fine_type_id: string
          id: string
          reason: string
          sort: number
          team_id: string
        }
        ComputedFields: never
        Insert: {
          fine_type_id: string
          id?: string
          reason: string
          sort?: number
          team_id: string
        }
        Update: {
          fine_type_id?: string
          id?: string
          reason?: string
          sort?: number
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "common_fine_fine_type_id_fkey"
            columns: ["fine_type_id"]
            isOneToOne: false
            referencedRelation: "fine_type"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "common_fine_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
        ]
      }
      consent_log: {
        Row: {
          accepted: boolean
          at: string
          id: string
          kind: string
          member_id: string
        }
        ComputedFields: never
        Insert: {
          accepted: boolean
          at?: string
          id?: string
          kind: string
          member_id: string
        }
        Update: {
          accepted?: boolean
          at?: string
          id?: string
          kind?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consent_log_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
        ]
      }
      content_report: {
        Row: {
          created_at: string
          id: string
          kind: string
          reason: string
          reporter_id: string
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          target_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          reason: string
          reporter_id: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          target_id: string
          team_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          reason?: string
          reporter_id?: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          target_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_report_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_report_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_report_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
        ]
      }
      dispute_vote: {
        Row: {
          created_at: string
          dispute_id: string
          member_id: string
          uphold: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dispute_id: string
          member_id: string
          uphold: boolean
        }
        Update: {
          created_at?: string
          dispute_id?: string
          member_id?: string
          uphold?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "dispute_vote_dispute_id_fkey"
            columns: ["dispute_id"]
            isOneToOne: false
            referencedRelation: "fine_dispute"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dispute_vote_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
        ]
      }
      fine: {
        Row: {
          amount_cents: number
          comments_closed: boolean
          created_at: string
          expires_at: string
          fine_type_id: string
          id: string
          issuer_id: string
          proof_kind: string | null
          proof_ref: string | null
          reason: string
          split: Database["public"]["Enums"]["split_mode"]
          state: Database["public"]["Enums"]["fine_state"]
          team_id: string
          validated_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          comments_closed?: boolean
          created_at?: string
          expires_at: string
          fine_type_id: string
          id?: string
          issuer_id: string
          proof_kind?: string | null
          proof_ref?: string | null
          reason: string
          split?: Database["public"]["Enums"]["split_mode"]
          state?: Database["public"]["Enums"]["fine_state"]
          team_id: string
          validated_at?: string | null
        }
        Update: {
          amount_cents?: number
          comments_closed?: boolean
          created_at?: string
          expires_at?: string
          fine_type_id?: string
          id?: string
          issuer_id?: string
          proof_kind?: string | null
          proof_ref?: string | null
          reason?: string
          split?: Database["public"]["Enums"]["split_mode"]
          state?: Database["public"]["Enums"]["fine_state"]
          team_id?: string
          validated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fine_fine_type_id_fkey"
            columns: ["fine_type_id"]
            isOneToOne: false
            referencedRelation: "fine_type"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fine_issuer_id_fkey"
            columns: ["issuer_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fine_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
        ]
      }
      fine_comment: {
        Row: {
          body: string | null
          created_at: string
          fine_id: string
          gif_url: string | null
          id: string
          member_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          fine_id: string
          gif_url?: string | null
          id?: string
          member_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          fine_id?: string
          gif_url?: string | null
          id?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fine_comment_fine_id_fkey"
            columns: ["fine_id"]
            isOneToOne: false
            referencedRelation: "fine"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fine_comment_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
        ]
      }
      fine_dispute: {
        Row: {
          closed_at: string | null
          closes_at: string
          created_at: string
          fine_id: string
          id: string
          member_id: string
          outcome: Database["public"]["Enums"]["fine_state"] | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          closes_at: string
          created_at?: string
          fine_id: string
          id?: string
          member_id: string
          outcome?: Database["public"]["Enums"]["fine_state"] | null
          reason: string
        }
        Update: {
          closed_at?: string | null
          closes_at?: string
          created_at?: string
          fine_id?: string
          id?: string
          member_id?: string
          outcome?: Database["public"]["Enums"]["fine_state"] | null
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "fine_dispute_fine_id_fkey"
            columns: ["fine_id"]
            isOneToOne: true
            referencedRelation: "fine"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fine_dispute_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
        ]
      }
      fine_offender: {
        Row: {
          fine_id: string
          member_id: string
          paid_claim_path: string | null
          paid_claimed_at: string | null
          share_cents: number
          state: Database["public"]["Enums"]["fine_state"]
        }
        ComputedFields: never
        Insert: {
          fine_id: string
          member_id: string
          paid_claim_path?: string | null
          paid_claimed_at?: string | null
          share_cents: number
          state?: Database["public"]["Enums"]["fine_state"]
        }
        Update: {
          fine_id?: string
          member_id?: string
          paid_claim_path?: string | null
          paid_claimed_at?: string | null
          share_cents?: number
          state?: Database["public"]["Enums"]["fine_state"]
        }
        Relationships: [
          {
            foreignKeyName: "fine_offender_fine_id_fkey"
            columns: ["fine_id"]
            isOneToOne: false
            referencedRelation: "fine"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fine_offender_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
        ]
      }
      fine_second: {
        Row: {
          created_at: string
          fine_id: string
          member_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fine_id: string
          member_id: string
        }
        Update: {
          created_at?: string
          fine_id?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fine_second_fine_id_fkey"
            columns: ["fine_id"]
            isOneToOne: false
            referencedRelation: "fine"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fine_second_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
        ]
      }
      fine_type: {
        Row: {
          active: boolean
          amount_cents: number | null
          id: string
          is_mellon: boolean
          max_cents: number | null
          min_cents: number | null
          name: string
          sort: number
          team_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount_cents?: number | null
          id?: string
          is_mellon?: boolean
          max_cents?: number | null
          min_cents?: number | null
          name: string
          sort?: number
          team_id: string
        }
        Update: {
          active?: boolean
          amount_cents?: number | null
          id?: string
          is_mellon?: boolean
          max_cents?: number | null
          min_cents?: number | null
          name?: string
          sort?: number
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fine_type_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting: {
        Row: {
          created_at: string
          done_at: string | null
          id: string
          place: string | null
          repeat_rule: string | null
          starts_at: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done_at?: string | null
          id?: string
          place?: string | null
          repeat_rule?: string | null
          starts_at: string
          team_id: string
        }
        Update: {
          created_at?: string
          done_at?: string | null
          id?: string
          place?: string | null
          repeat_rule?: string | null
          starts_at?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_rsvp: {
        Row: {
          answer: string
          answered_at: string
          attended: boolean | null
          marked_at: string | null
          marked_by: string | null
          meeting_id: string
          member_id: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          answered_at?: string
          attended?: boolean | null
          marked_at?: string | null
          marked_by?: string | null
          meeting_id: string
          member_id: string
        }
        Update: {
          answer?: string
          answered_at?: string
          attended?: boolean | null
          marked_at?: string | null
          marked_by?: string | null
          meeting_id?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_rsvp_marked_by_fkey"
            columns: ["marked_by"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_rsvp_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meeting"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meeting_rsvp_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
        ]
      }
      member: {
        Row: {
          active: boolean
          can_issue: boolean
          created_at: string
          display_name: string
          email: string | null
          id: string
          left_at: string | null
          mug_shot_path: string | null
          paused: boolean
          phone: string
          role: Database["public"]["Enums"]["member_role"]
          rulebook_accepted_at: string | null
          team_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          can_issue?: boolean
          created_at?: string
          display_name: string
          email?: string | null
          id?: string
          left_at?: string | null
          mug_shot_path?: string | null
          paused?: boolean
          phone: string
          role?: Database["public"]["Enums"]["member_role"]
          rulebook_accepted_at?: string | null
          team_id: string
          user_id?: string | null
        }
        Update: {
          active?: boolean
          can_issue?: boolean
          created_at?: string
          display_name?: string
          email?: string | null
          id?: string
          left_at?: string | null
          mug_shot_path?: string | null
          paused?: boolean
          phone?: string
          role?: Database["public"]["Enums"]["member_role"]
          rulebook_accepted_at?: string | null
          team_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "member_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_log: {
        Row: {
          action: string
          actor_id: string
          at: string
          detail: Json | null
          id: string
          reason: string
          target_id: string
          target_kind: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          at?: string
          detail?: Json | null
          id?: string
          reason: string
          target_id: string
          target_kind?: string
          team_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          at?: string
          detail?: Json | null
          id?: string
          reason?: string
          target_id?: string
          target_kind?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moderation_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_log_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
        ]
      }
      pot_entry: {
        Row: {
          amount_cents: number
          approved_by: string | null
          created_at: string
          description: string
          direction: string
          id: string
          occurred_on: string
          receipt_path: string | null
          recorded_by: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          approved_by?: string | null
          created_at?: string
          description: string
          direction: string
          id?: string
          occurred_on?: string
          receipt_path?: string | null
          recorded_by: string
          team_id: string
        }
        Update: {
          amount_cents?: number
          approved_by?: string | null
          created_at?: string
          description?: string
          direction?: string
          id?: string
          occurred_on?: string
          receipt_path?: string | null
          recorded_by?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pot_entry_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pot_entry_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pot_entry_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
        ]
      }
      problem_report: {
        Row: {
          app_version: string | null
          area: string
          created_at: string
          description: string
          id: string
          issue_number: number | null
          issue_url: string | null
          member_id: string | null
          ref: string
          send_error: string | null
          sent_at: string | null
          team_id: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          area: string
          created_at?: string
          description: string
          id?: string
          issue_number?: number | null
          issue_url?: string | null
          member_id?: string | null
          ref?: string
          send_error?: string | null
          sent_at?: string | null
          team_id?: string | null
          user_agent?: string | null
        }
        Update: {
          app_version?: string | null
          area?: string
          created_at?: string
          description?: string
          id?: string
          issue_number?: number | null
          issue_url?: string | null
          member_id?: string | null
          ref?: string
          send_error?: string | null
          sent_at?: string | null
          team_id?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "problem_report_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "problem_report_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
        ]
      }
      push_outbox: {
        Row: {
          body: string
          created_at: string
          error: string | null
          id: string
          member_id: string
          sent_at: string | null
          title: string
          url: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          error?: string | null
          id?: string
          member_id: string
          sent_at?: string | null
          title: string
          url?: string | null
          user_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          error?: string | null
          id?: string
          member_id?: string
          sent_at?: string | null
          title?: string
          url?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_outbox_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscription: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          member_id: string
          p256dh: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          member_id: string
          p256dh: string
          user_id?: string | null
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          member_id?: string
          p256dh?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_subscription_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
        ]
      }
      season: {
        Row: {
          accent: string | null
          ends_day: number | null
          ends_month: number | null
          key: string
          name: string
          note: string
          sort: number
          starts_day: number | null
          starts_month: number | null
          tag: string
        }
        ComputedFields: never
        Insert: {
          accent?: string | null
          ends_day?: number | null
          ends_month?: number | null
          key: string
          name: string
          note: string
          sort?: number
          starts_day?: number | null
          starts_month?: number | null
          tag: string
        }
        Update: {
          accent?: string | null
          ends_day?: number | null
          ends_month?: number | null
          key?: string
          name?: string
          note?: string
          sort?: number
          starts_day?: number | null
          starts_month?: number | null
          tag?: string
        }
        Relationships: []
      }
      season_result: {
        Row: {
          award: string
          decided_at: string
          display_name: string
          id: string
          label: string
          member_id: string | null
          period_end: string
          period_start: string
          stat: number
          team_id: string
        }
        ComputedFields: never
        Insert: {
          award: string
          decided_at?: string
          display_name: string
          id?: string
          label: string
          member_id?: string | null
          period_end: string
          period_start: string
          stat: number
          team_id: string
        }
        Update: {
          award?: string
          decided_at?: string
          display_name?: string
          id?: string
          label?: string
          member_id?: string | null
          period_end?: string
          period_start?: string
          stat?: number
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "season_result_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_result_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
        ]
      }
      team: {
        Row: {
          account_name: string | null
          account_number: string | null
          background_credit: string | null
          background_link: string | null
          background_url: string | null
          bank_name: string | null
          branch_code: string | null
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          discreet_push: boolean
          fine_sound: string
          giphy_enabled: boolean
          giphy_rating: string
          id: string
          join_code: string | null
          join_code_expires_at: string | null
          max_share_percent: number | null
          monthly_cap_cents: number
          name: string
          pay_link: string | null
          pay_reference_prefix: string | null
          payshap_proxy: string | null
          per_target_weekly_limit: number | null
          rulebook: string | null
          season_auto: boolean
          season_key: string | null
          second_window_hours: number
          sound_on: boolean
          theme: string
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          account_number?: string | null
          background_credit?: string | null
          background_link?: string | null
          background_url?: string | null
          bank_name?: string | null
          branch_code?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          discreet_push?: boolean
          fine_sound?: string
          giphy_enabled?: boolean
          giphy_rating?: string
          id?: string
          join_code?: string | null
          join_code_expires_at?: string | null
          max_share_percent?: number | null
          monthly_cap_cents?: number
          name: string
          pay_link?: string | null
          pay_reference_prefix?: string | null
          payshap_proxy?: string | null
          per_target_weekly_limit?: number | null
          rulebook?: string | null
          season_auto?: boolean
          season_key?: string | null
          second_window_hours?: number
          sound_on?: boolean
          theme?: string
        }
        Update: {
          account_name?: string | null
          account_number?: string | null
          background_credit?: string | null
          background_link?: string | null
          background_url?: string | null
          bank_name?: string | null
          branch_code?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          discreet_push?: boolean
          fine_sound?: string
          giphy_enabled?: boolean
          giphy_rating?: string
          id?: string
          join_code?: string | null
          join_code_expires_at?: string | null
          max_share_percent?: number | null
          monthly_cap_cents?: number
          name?: string
          pay_link?: string | null
          pay_reference_prefix?: string | null
          payshap_proxy?: string | null
          per_target_weekly_limit?: number | null
          rulebook?: string | null
          season_auto?: boolean
          season_key?: string | null
          second_window_hours?: number
          sound_on?: boolean
          theme?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_season_key_fkey"
            columns: ["season_key"]
            isOneToOne: false
            referencedRelation: "season"
            referencedColumns: ["key"]
          },
        ]
      }
      team_secret: {
        Row: {
          giphy_key: string | null
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          giphy_key?: string | null
          team_id: string
          updated_at?: string
        }
        Update: {
          giphy_key?: string | null
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_secret_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      member_tab: {
        Row: {
          display_name: string | null
          member_id: string | null
          owed_cents: number | null
          paid_cents: number | null
          team_id: string | null
          unpaid_count: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "fine_offender_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "member"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      add_comment: {
        Args: { p_body?: string; p_fine_id: string; p_gif_url?: string }
        Returns: string
      }
      add_member: {
        Args: { p_display_name: string; p_phone: string }
        Returns: string
      }
      add_pot_entry: {
        Args: {
          p_amount_cents: number
          p_description: string
          p_direction: string
          p_occurred_on?: string
          p_receipt_path?: string
        }
        Returns: string
      }
      approve_pot_entry: { Args: { p_entry_id: string }; Returns: undefined }
      bury_expired_fines: { Args: Record<PropertyKey, never>; Returns: number }
      cancel_meeting: { Args: { p_meeting_id: string }; Returns: undefined }
      cast_dispute_vote: {
        Args: { p_fine_id: string; p_uphold: boolean }
        Returns: undefined
      }
      claim_my_payment: { Args: { p_path: string }; Returns: number }
      claim_share_paid: {
        Args: { p_fine_id: string; p_path: string }
        Returns: undefined
      }
      close_expired_disputes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      close_season: {
        Args: { p_label: string; p_since?: string }
        Returns: number
      }
      close_team: { Args: { p_typed_name: string }; Returns: undefined }
      complete_meeting: { Args: { p_meeting_id: string }; Returns: undefined }
      create_team: {
        Args: { p_display_name: string; p_team_name: string }
        Returns: string
      }
      delete_comment: { Args: { p_comment_id: string }; Returns: undefined }
      delete_common_fine: { Args: { p_id: string }; Returns: undefined }
      delete_push_subscription: {
        Args: { p_endpoint: string }
        Returns: undefined
      }
      export_my_data: { Args: Record<PropertyKey, never>; Returns: Json }
      issue_fine: {
        Args: {
          p_amount_cents?: number
          p_fine_type_id: string
          p_member_ids: string[]
          p_proof_kind?: string
          p_proof_ref?: string
          p_reason: string
          p_split?: Database["public"]["Enums"]["split_mode"]
        }
        Returns: string
      }
      join_with_code: {
        Args: { p_code: string; p_display_name: string }
        Returns: string
      }
      leave_team: { Args: Record<PropertyKey, never>; Returns: undefined }
      mark_attendance: {
        Args: { p_attended: boolean; p_meeting_id: string; p_member_id: string }
        Returns: undefined
      }
      meeting_roll: {
        Args: { p_meeting_id: string }
        Returns: {
          answer: string
          attended: boolean
          display_name: string
          member_id: string
        }[]
      }
      my_teams: {
        Args: Record<PropertyKey, never>
        Returns: {
          is_active: boolean
          name: string
          role: Database["public"]["Enums"]["member_role"]
          team_id: string
          theme: string
        }[]
      }
      open_reports: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          kind: string
          reason: string
          target_id: string
        }[]
      }
      post_announcement: { Args: { p_body: string }; Returns: string }
      raise_dispute: {
        Args: { p_fine_id: string; p_reason: string }
        Returns: string
      }
      record_consent: {
        Args: { p_accepted: boolean; p_kind: string }
        Returns: undefined
      }
      remove_fine_proof: { Args: { p_fine_id: string }; Returns: undefined }
      remove_mug_shot: { Args: { p_member_id: string }; Returns: undefined }
      report_content: {
        Args: { p_kind: string; p_reason: string; p_target_id: string }
        Returns: string
      }
      report_problem: {
        Args: {
          p_app_version?: string
          p_area: string
          p_description: string
          p_user_agent?: string
        }
        Returns: string
      }
      resolve_report: {
        Args: { p_report_id: string; p_resolution: string }
        Returns: undefined
      }
      restore_fine: { Args: { p_fine_id: string }; Returns: undefined }
      revoke_join_code: { Args: Record<PropertyKey, never>; Returns: undefined }
      rotate_join_code: {
        Args: { p_days?: number }
        Returns: {
          code: string
          expires_at: string
        }[]
      }
      save_push_subscription: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string }
        Returns: undefined
      }
      schedule_meeting: {
        Args: { p_place?: string; p_repeat_rule?: string; p_starts_at: string }
        Returns: string
      }
      second_fine: { Args: { p_fine_id: string }; Returns: undefined }
      set_active_team: { Args: { p_team_id: string }; Returns: undefined }
      set_bank_details: {
        Args: {
          p_account_name?: string
          p_account_number?: string
          p_bank_name?: string
          p_branch_code?: string
          p_reference_prefix?: string
        }
        Returns: undefined
      }
      set_can_issue: {
        Args: { p_can: boolean; p_member_id: string }
        Returns: undefined
      }
      set_comments_closed: {
        Args: { p_closed: boolean; p_fine_id: string }
        Returns: undefined
      }
      set_discreet_push: { Args: { p_on: boolean }; Returns: undefined }
      set_fair_play: {
        Args: { p_share: number; p_weekly: number }
        Returns: undefined
      }
      set_fine_proof: {
        Args: { p_fine_id: string; p_kind: string; p_ref: string }
        Returns: undefined
      }
      set_fine_sound: { Args: { p_sound: string }; Returns: undefined }
      set_fine_type_amounts: {
        Args: {
          p_amount_cents?: number
          p_fine_type_id: string
          p_max_cents?: number
          p_min_cents?: number
        }
        Returns: undefined
      }
      set_giphy_key: {
        Args: { p_key: string; p_rating?: string }
        Returns: undefined
      }
      set_member_active: {
        Args: { p_active: boolean; p_member_id: string }
        Returns: undefined
      }
      set_member_role: {
        Args: {
          p_member_id: string
          p_role: Database["public"]["Enums"]["member_role"]
        }
        Returns: undefined
      }
      set_mug_shot: { Args: { p_path: string }; Returns: undefined }
      set_my_paused: { Args: { p_paused: boolean }; Returns: undefined }
      set_pay_link: {
        Args: { p_proxy: string; p_url: string }
        Returns: undefined
      }
      set_rsvp: {
        Args: { p_answer: string; p_meeting_id: string }
        Returns: undefined
      }
      set_rulebook: { Args: { p_text: string }; Returns: undefined }
      set_share_paid: {
        Args: { p_fine_id: string; p_member_id: string; p_paid: boolean }
        Returns: undefined
      }
      set_team_background: {
        Args: { p_credit: string; p_link: string; p_url: string }
        Returns: undefined
      }
      set_team_look: {
        Args: {
          p_clear_season?: boolean
          p_season_auto?: boolean
          p_season_key?: string
          p_sound_on?: boolean
          p_theme?: string
        }
        Returns: undefined
      }
      team_audit: {
        Args: { p_limit?: number }
        Returns: {
          action: string
          actor: string
          at: string
          reason: string
          target_kind: string
        }[]
      }
      team_close_blockers: {
        Args: Record<PropertyKey, never>
        Returns: {
          display_name: string
        }[]
      }
      team_for_code: {
        Args: { p_code: string }
        Returns: {
          already_member: boolean
          team_name: string
        }[]
      }
      update_my_profile: {
        Args: {
          p_clear_email?: boolean
          p_display_name?: string
          p_email?: string
        }
        Returns: undefined
      }
      update_team: {
        Args: {
          p_name?: string
          p_second_window_hours?: number
          p_theme?: string
        }
        Returns: undefined
      }
      upsert_common_fine: {
        Args: {
          p_fine_type_id: string
          p_id: string
          p_reason: string
          p_sort?: number
        }
        Returns: string
      }
      void_fine: {
        Args: { p_fine_id: string; p_reason: string }
        Returns: undefined
      }
    }
    Enums: {
      fine_state:
        | "proposed"
        | "valid"
        | "disputed"
        | "upheld"
        | "overturned"
        | "payment_pending"
        | "paid"
        | "buried"
        | "withdrawn"
      member_role: "member" | "treasurer" | "admin"
      split_mode: "each" | "split"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      fine_state: [
        "proposed",
        "valid",
        "disputed",
        "upheld",
        "overturned",
        "payment_pending",
        "paid",
        "buried",
        "withdrawn",
      ],
      member_role: ["member", "treasurer", "admin"],
      split_mode: ["each", "split"],
    },
  },
} as const
