// Generated from the local migration. Run pnpm types:local to regenerate.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      admin_audit_logs: {
        Row: {
          id: string
          actor_id: string | null
          action: string
          target_type: string
          target_id: string | null
          sanitized_details: Json
          created_at: string
        }
        Insert: {
          id?: string
          actor_id?: string | null
          action: string
          target_type: string
          target_id?: string | null
          sanitized_details?: Json
          created_at?: string
        }
        Update: {
          id?: string
          actor_id?: string | null
          action?: string
          target_type?: string
          target_id?: string | null
          sanitized_details?: Json
          created_at?: string
        }
        Relationships: []
      }
      admin_roles: {
        Row: {
          user_id: string
          role: string
          enabled: boolean
          created_at: string
        }
        Insert: {
          user_id: string
          role: string
          enabled?: boolean
          created_at?: string
        }
        Update: {
          user_id?: string
          role?: string
          enabled?: boolean
          created_at?: string
        }
        Relationships: []
      }
      ai_pricing: {
        Row: {
          id: string
          provider: string
          model: string
          version: string
          unit_config: Json
          source_url: string
          checked_on: string
          effective_from: string
          created_at: string
        }
        Insert: {
          id?: string
          provider: string
          model: string
          version: string
          unit_config: Json
          source_url: string
          checked_on: string
          effective_from: string
          created_at?: string
        }
        Update: {
          id?: string
          provider?: string
          model?: string
          version?: string
          unit_config?: Json
          source_url?: string
          checked_on?: string
          effective_from?: string
          created_at?: string
        }
        Relationships: []
      }
      ai_settings: {
        Row: {
          id: number
          user_daily_limit: number
          global_daily_limit: number
          daily_budget_usd: number | null
          enabled: boolean
          version: number
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          id: number
          user_daily_limit: number
          global_daily_limit: number
          daily_budget_usd?: number | null
          enabled?: boolean
          version?: number
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          id?: number
          user_daily_limit?: number
          global_daily_limit?: number
          daily_budget_usd?: number | null
          enabled?: boolean
          version?: number
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      ai_usage_events: {
        Row: {
          id: string
          generation_id: string | null
          user_id: string | null
          day: string
          mode: string
          provider: string
          model: string
          pricing_version: string | null
          reserved_usd: number
          estimated_usd: number | null
          actual_usd: number | null
          billing_state: string
          over_reserve: boolean
          over_reserve_acknowledged: boolean
          provider_request_id: string | null
          input_tokens: number | null
          input_image_tokens: number | null
          output_tokens: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          generation_id?: string | null
          user_id?: string | null
          day: string
          mode: string
          provider: string
          model: string
          pricing_version?: string | null
          reserved_usd?: number
          estimated_usd?: number | null
          actual_usd?: number | null
          billing_state: string
          over_reserve?: boolean
          over_reserve_acknowledged?: boolean
          provider_request_id?: string | null
          input_tokens?: number | null
          input_image_tokens?: number | null
          output_tokens?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          generation_id?: string | null
          user_id?: string | null
          day?: string
          mode?: string
          provider?: string
          model?: string
          pricing_version?: string | null
          reserved_usd?: number
          estimated_usd?: number | null
          actual_usd?: number | null
          billing_state?: string
          over_reserve?: boolean
          over_reserve_acknowledged?: boolean
          provider_request_id?: string | null
          input_tokens?: number | null
          input_image_tokens?: number | null
          output_tokens?: number | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_events_generation_id_fkey"
            columns: ["generation_id"]
            isOneToOne: true
            referencedRelation: "generations"
            referencedColumns: ["id"]
          },
        ]
      }
      consents: {
        Row: {
          id: string
          user_id: string
          policy_version: string
          accepted_at: string
          scope: string
          created_at: string
          withdrawn_at: string | null
        }
        Insert: {
          id?: string
          user_id: string
          policy_version: string
          accepted_at?: string
          scope: string
          created_at?: string
          withdrawn_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          policy_version?: string
          accepted_at?: string
          scope?: string
          created_at?: string
          withdrawn_at?: string | null
        }
        Relationships: []
      }
      deletion_jobs: {
        Row: {
          id: string
          user_id: string | null
          scope: string
          target_id: string | null
          status: string
          phase: string
          attempts: number
          error_code: string | null
          receipt_hash: string | null
          receipt_expires_at: string | null
          lease_until: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string | null
          scope: string
          target_id?: string | null
          status?: string
          phase?: string
          attempts?: number
          error_code?: string | null
          receipt_hash?: string | null
          receipt_expires_at?: string | null
          lease_until?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string | null
          scope?: string
          target_id?: string | null
          status?: string
          phase?: string
          attempts?: number
          error_code?: string | null
          receipt_hash?: string | null
          receipt_expires_at?: string | null
          lease_until?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      deletion_manifest: {
        Row: {
          job_id: string
          bucket: string
          path: string
          removed: boolean
        }
        Insert: {
          job_id: string
          bucket: string
          path: string
          removed?: boolean
        }
        Update: {
          job_id?: string
          bucket?: string
          path?: string
          removed?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "deletion_manifest_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "deletion_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      export_jobs: {
        Row: {
          id: string
          user_id: string
          status: string
          expires_at: string
          output_path: string | null
          byte_size: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          user_id: string
          status?: string
          expires_at?: string
          output_path?: string | null
          byte_size?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          status?: string
          expires_at?: string
          output_path?: string | null
          byte_size?: number | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      generation_feedback: {
        Row: {
          generation_id: string
          user_id: string
          pet_id: string
          similarity: number
          style_score: number
          note: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          generation_id: string
          user_id: string
          pet_id: string
          similarity: number
          style_score: number
          note?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          generation_id?: string
          user_id?: string
          pet_id?: string
          similarity?: number
          style_score?: number
          note?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "generation_feedback_generation_id_pet_id_user_id_fkey"
            columns: ["generation_id","pet_id","user_id"]
            isOneToOne: false
            referencedRelation: "generations"
            referencedColumns: ["id","pet_id","user_id"]
          },
        ]
      }
      generation_inputs: {
        Row: {
          generation_id: string
          photo_id: string
          pet_id: string
          user_id: string
          position: number
          created_at: string
        }
        Insert: {
          generation_id: string
          photo_id: string
          pet_id: string
          user_id: string
          position: number
          created_at?: string
        }
        Update: {
          generation_id?: string
          photo_id?: string
          pet_id?: string
          user_id?: string
          position?: number
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "generation_inputs_generation_id_pet_id_user_id_fkey"
            columns: ["generation_id","pet_id","user_id"]
            isOneToOne: false
            referencedRelation: "generations"
            referencedColumns: ["id","pet_id","user_id"]
          },
          {
            foreignKeyName: "generation_inputs_photo_id_pet_id_user_id_fkey"
            columns: ["photo_id","pet_id","user_id"]
            isOneToOne: false
            referencedRelation: "pet_photos"
            referencedColumns: ["id","pet_id","user_id"]
          },
        ]
      }
      generations: {
        Row: {
          id: string
          user_id: string
          pet_id: string
          style_id: string
          parent_id: string | null
          request_key: string
          request_payload: Json
          provider: string
          model: string
          prompt_version: number
          prompt_text: string
          options: Json
          status: string
          output_path: string | null
          error_code: string | null
          provider_request_id: string | null
          started_at: string | null
          finished_at: string | null
          lease_until: string | null
          created_at: string
          updated_at: string
          request_hash: string
          mode: string | null
        }
        Insert: {
          id?: string
          user_id: string
          pet_id: string
          style_id: string
          parent_id?: string | null
          request_key: string
          request_payload: Json
          provider: string
          model: string
          prompt_version: number
          prompt_text: string
          options: Json
          status: string
          output_path?: string | null
          error_code?: string | null
          provider_request_id?: string | null
          started_at?: string | null
          finished_at?: string | null
          lease_until?: string | null
          created_at?: string
          updated_at?: string
          request_hash: string
          mode?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          pet_id?: string
          style_id?: string
          parent_id?: string | null
          request_key?: string
          request_payload?: Json
          provider?: string
          model?: string
          prompt_version?: number
          prompt_text?: string
          options?: Json
          status?: string
          output_path?: string | null
          error_code?: string | null
          provider_request_id?: string | null
          started_at?: string | null
          finished_at?: string | null
          lease_until?: string | null
          created_at?: string
          updated_at?: string
          request_hash?: string
          mode?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "generations_parent_id_pet_id_user_id_fkey"
            columns: ["parent_id","pet_id","user_id"]
            isOneToOne: false
            referencedRelation: "generations"
            referencedColumns: ["id","pet_id","user_id"]
          },
          {
            foreignKeyName: "generations_pet_id_user_id_fkey"
            columns: ["pet_id","user_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id","user_id"]
          },
          {
            foreignKeyName: "generations_style_id_fkey"
            columns: ["style_id"]
            isOneToOne: false
            referencedRelation: "styles"
            referencedColumns: ["id"]
          },
        ]
      }
      letters: {
        Row: {
          id: string
          user_id: string
          pet_id: string
          title: string
          body: string
          written_on: string
          version: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          pet_id: string
          title: string
          body: string
          written_on: string
          version?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          pet_id?: string
          title?: string
          body?: string
          written_on?: string
          version?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "letters_pet_id_user_id_fkey"
            columns: ["pet_id","user_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id","user_id"]
          },
        ]
      }
      memories: {
        Row: {
          id: string
          user_id: string
          pet_id: string
          title: string
          body: string
          event_date: string | null
          version: number
          status: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          pet_id: string
          title: string
          body?: string
          event_date?: string | null
          version?: number
          status?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          pet_id?: string
          title?: string
          body?: string
          event_date?: string | null
          version?: number
          status?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "memories_pet_id_user_id_fkey"
            columns: ["pet_id","user_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id","user_id"]
          },
        ]
      }
      memory_media: {
        Row: {
          id: string
          memory_id: string
          pet_id: string
          user_id: string
          storage_path: string
          thumbnail_path: string | null
          mime_type: string
          byte_size: number
          thumbnail_size: number
          width: number
          height: number
          state: string
          position: number | null
          created_at: string
        }
        Insert: {
          id: string
          memory_id: string
          pet_id: string
          user_id: string
          storage_path: string
          thumbnail_path?: string | null
          mime_type: string
          byte_size: number
          thumbnail_size?: number
          width: number
          height: number
          state?: string
          position?: number | null
          created_at?: string
        }
        Update: {
          id?: string
          memory_id?: string
          pet_id?: string
          user_id?: string
          storage_path?: string
          thumbnail_path?: string | null
          mime_type?: string
          byte_size?: number
          thumbnail_size?: number
          width?: number
          height?: number
          state?: string
          position?: number | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "memory_media_memory_id_pet_id_user_id_fkey"
            columns: ["memory_id","pet_id","user_id"]
            isOneToOne: false
            referencedRelation: "memories"
            referencedColumns: ["id","pet_id","user_id"]
          },
        ]
      }
      pet_photos: {
        Row: {
          id: string
          user_id: string
          pet_id: string
          storage_path: string
          mime_type: string
          byte_size: number
          width: number
          height: number
          deleting: boolean
          created_at: string
        }
        Insert: {
          id: string
          user_id: string
          pet_id: string
          storage_path: string
          mime_type: string
          byte_size: number
          width: number
          height: number
          deleting?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          pet_id?: string
          storage_path?: string
          mime_type?: string
          byte_size?: number
          width?: number
          height?: number
          deleting?: boolean
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pet_photos_pet_id_user_id_fkey"
            columns: ["pet_id","user_id"]
            isOneToOne: false
            referencedRelation: "pets"
            referencedColumns: ["id","user_id"]
          },
        ]
      }
      pets: {
        Row: {
          id: string
          user_id: string
          name: string
          breed: string | null
          traits: string | null
          deleting: boolean
          created_at: string
          updated_at: string
          birth_date: string | null
          adoption_date: string | null
          memorial_date: string | null
          sex: string | null
          life_status: string
          appearance_notes: string | null
          representative_generation_id: string | null
          deletion_state: string | null
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          breed?: string | null
          traits?: string | null
          deleting?: boolean
          created_at?: string
          updated_at?: string
          birth_date?: string | null
          adoption_date?: string | null
          memorial_date?: string | null
          sex?: string | null
          life_status?: string
          appearance_notes?: string | null
          representative_generation_id?: string | null
          deletion_state?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          breed?: string | null
          traits?: string | null
          deleting?: boolean
          created_at?: string
          updated_at?: string
          birth_date?: string | null
          adoption_date?: string | null
          memorial_date?: string | null
          sex?: string | null
          life_status?: string
          appearance_notes?: string | null
          representative_generation_id?: string | null
          deletion_state?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pets_rep_generation_fk"
            columns: ["representative_generation_id","id","user_id"]
            isOneToOne: false
            referencedRelation: "generations"
            referencedColumns: ["id","pet_id","user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          user_id: string
          display_name: string | null
          account_status: string
          onboarded_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id: string
          display_name?: string | null
          account_status?: string
          onboarded_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          display_name?: string | null
          account_status?: string
          onboarded_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          key: string
          window_start: string
          hits: number
        }
        Insert: {
          key: string
          window_start: string
          hits: number
        }
        Update: {
          key?: string
          window_start?: string
          hits?: number
        }
        Relationships: []
      }
      styles: {
        Row: {
          id: string
          slug: string
          version: number
          name: string
          description: string
          prompt_template: string
          reference_paths: string[]
          enabled: boolean
          created_at: string
        }
        Insert: {
          id?: string
          slug: string
          version: number
          name: string
          description: string
          prompt_template: string
          reference_paths?: string[]
          enabled?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          slug?: string
          version?: number
          name?: string
          description?: string
          prompt_template?: string
          reference_paths?: string[]
          enabled?: boolean
          created_at?: string
        }
        Relationships: []
      }
      usage_daily: {
        Row: {
          day: string
          user_id: string
          attempts: number
        }
        Insert: {
          day: string
          user_id: string
          attempts?: number
        }
        Update: {
          day?: string
          user_id?: string
          attempts?: number
        }
        Relationships: []
      }
      usage_global_daily: {
        Row: {
          day: string
          attempts: number
        }
        Insert: {
          day: string
          attempts?: number
        }
        Update: {
          day?: string
          attempts?: number
        }
        Relationships: []
      }
    }
    Views: Record<never, never>
    Functions: {
      last_walk: {
        Args: {
          p_action: string
          p_user: string | null
          p_data: Json
        }
        Returns: Json
      }
      last_walk_active: {
        Args: {
          p_user: string | null
          p_lock: string
        }
        Returns: undefined
      }
      last_walk_admin: {
        Args: {
          p_action: string
          p_user: string | null
          p_data: Json
        }
        Returns: Json
      }
      last_walk_admin_role: {
        Args: {
          p_user: string | null
        }
        Returns: string
      }
      last_walk_consent_active: {
        Args: {
          p_user: string | null
          p_version: string
        }
        Returns: boolean
      }
      last_walk_generation: {
        Args: {
          p_id: string
          p_user: string | null
          p_detail: boolean
        }
        Returns: Json
      }
      last_walk_memory: {
        Args: {
          p_action: string
          p_user: string | null
          p_data: Json
        }
        Returns: Json
      }
      last_walk_memory_json: {
        Args: {
          p_id: string
          p_user: string | null
          p_staged: boolean
        }
        Returns: Json
      }
      last_walk_pet: {
        Args: {
          p_id: string
          p_user: string | null
        }
        Returns: Json
      }
      last_walk_privacy: {
        Args: {
          p_action: string
          p_user: string | null
          p_data: Json
        }
        Returns: Json
      }
      last_walk_profile: {
        Args: {
          p_user: string | null
        }
        Returns: Json
      }
      last_walk_spent: {
        Args: {
          p_day: string
        }
        Returns: number
      }
      last_walk_storage_used: {
        Args: {
          p_user: string | null
        }
        Returns: number
      }
    }
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}
