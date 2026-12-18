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
      _data_rights_gate: {
        Row: {
          kind: string
          txid: number
        }
        ComputedFields: never
        Insert: {
          kind: string
          txid: number
        }
        Update: {
          kind?: string
          txid?: number
        }
        Relationships: []
      }
      admin_audit_logs: {
        Row: {
          action: string
          admin_email: string | null
          admin_id: string
          created_at: string
          details: NonNullable<Json>
          id: string
          status: string
          target_id: string | null
          target_type: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_email?: string | null
          admin_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          status?: string
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          admin_email?: string | null
          admin_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          status?: string
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: []
      }
      advertisement_categories: {
        Row: {
          created_at: string
          description: string | null
          icon: string | null
          id: string
          is_active: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      advertisements: {
        Row: {
          category: string
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          currency: string | null
          description: string
          featured_until: string | null
          id: string
          image_urls: string[] | null
          is_active: boolean
          is_service: boolean
          price: number | null
          subcategory: string | null
          title: string
          updated_at: string
          user_id: string
          view_count: number | null
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          currency?: string | null
          description: string
          featured_until?: string | null
          id?: string
          image_urls?: string[] | null
          is_active?: boolean
          is_service?: boolean
          price?: number | null
          subcategory?: string | null
          title: string
          updated_at?: string
          user_id: string
          view_count?: number | null
          website_url?: string | null
        }
        Update: {
          category?: string
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          currency?: string | null
          description?: string
          featured_until?: string | null
          id?: string
          image_urls?: string[] | null
          is_active?: boolean
          is_service?: boolean
          price?: number | null
          subcategory?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          view_count?: number | null
          website_url?: string | null
        }
        Relationships: []
      }
      ai_conversations: {
        Row: {
          context: Json | null
          conversation_type: string
          created_at: string
          id: string
          messages: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          context?: Json | null
          conversation_type: string
          created_at?: string
          id?: string
          messages?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          context?: Json | null
          conversation_type?: string
          created_at?: string
          id?: string
          messages?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_credit_ledger: {
        Row: {
          balance_after: number | null
          completion_tokens: number | null
          cost_usd_micros: number | null
          created_at: string
          credits: number
          doc_type: string | null
          event: string
          feature: string | null
          id: string
          model: string | null
          plan_key: string | null
          prompt_tokens: number | null
          request_id: string | null
          topup_credits: number | null
          topup_lots: Json | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          balance_after?: number | null
          completion_tokens?: number | null
          cost_usd_micros?: number | null
          created_at?: string
          credits: number
          doc_type?: string | null
          event: string
          feature?: string | null
          id?: string
          model?: string | null
          plan_key?: string | null
          prompt_tokens?: number | null
          request_id?: string | null
          topup_credits?: number | null
          topup_lots?: Json | null
          user_id?: string | null
        }
        Update: {
          balance_after?: number | null
          completion_tokens?: number | null
          cost_usd_micros?: number | null
          created_at?: string
          credits?: number
          doc_type?: string | null
          event?: string
          feature?: string | null
          id?: string
          model?: string | null
          plan_key?: string | null
          prompt_tokens?: number | null
          request_id?: string | null
          topup_credits?: number | null
          topup_lots?: Json | null
          user_id?: string | null
        }
        Relationships: []
      }
      ai_credit_lots: {
        Row: {
          amount_pence: number
          credits_purchased: number
          credits_remaining: number
          credits_voided: number
          currency: string
          expires_at: string
          id: string
          pack_id: string
          purchased_at: string
          status: string
          stripe_checkout_session_id: string
          stripe_payment_intent_id: string | null
          user_id: string | null
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount_pence: number
          credits_purchased: number
          credits_remaining: number
          credits_voided?: number
          currency: string
          expires_at: string
          id?: string
          pack_id: string
          purchased_at?: string
          status?: string
          stripe_checkout_session_id: string
          stripe_payment_intent_id?: string | null
          user_id?: string | null
          voided_at?: string | null
        }
        Update: {
          amount_pence?: number
          credits_purchased?: number
          credits_remaining?: number
          credits_voided?: number
          currency?: string
          expires_at?: string
          id?: string
          pack_id?: string
          purchased_at?: string
          status?: string
          stripe_checkout_session_id?: string
          stripe_payment_intent_id?: string | null
          user_id?: string | null
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_credit_lots_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "ai_topup_packs"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_model_prices: {
        Row: {
          input_usd_per_million: number
          model: string
          output_usd_per_million: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          input_usd_per_million: number
          model: string
          output_usd_per_million: number
          updated_at?: string
        }
        Update: {
          input_usd_per_million?: number
          model?: string
          output_usd_per_million?: number
          updated_at?: string
        }
        Relationships: []
      }
      ai_spend_alerts: {
        Row: {
          attempts: number
          claimed_until: string | null
          created_at: string
          last_error: string | null
          level: string
          month: string
          sent_at: string | null
          spend_gbp: number | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_until?: string | null
          created_at?: string
          last_error?: string | null
          level: string
          month: string
          sent_at?: string | null
          spend_gbp?: number | null
          status?: string
        }
        Update: {
          attempts?: number
          claimed_until?: string | null
          created_at?: string
          last_error?: string | null
          level?: string
          month?: string
          sent_at?: string | null
          spend_gbp?: number | null
          status?: string
        }
        Relationships: []
      }
      ai_spend_settings: {
        Row: {
          alert_email: string | null
          auto_pause_public_help: boolean
          gbp_per_usd: number
          id: boolean
          public_help_paused_month: string | null
          threshold_gbp: number
          updated_at: string
          updated_by: string | null
          warn_percent: number
        }
        ComputedFields: never
        Insert: {
          alert_email?: string | null
          auto_pause_public_help?: boolean
          gbp_per_usd?: number
          id?: boolean
          public_help_paused_month?: string | null
          threshold_gbp?: number
          updated_at?: string
          updated_by?: string | null
          warn_percent?: number
        }
        Update: {
          alert_email?: string | null
          auto_pause_public_help?: boolean
          gbp_per_usd?: number
          id?: boolean
          public_help_paused_month?: string | null
          threshold_gbp?: number
          updated_at?: string
          updated_by?: string | null
          warn_percent?: number
        }
        Relationships: []
      }
      ai_topup_checkouts: {
        Row: {
          amount_pence: number
          created_at: string
          credits: number
          id: string
          pack_id: string
          status: string
          stripe_checkout_session_id: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_pence: number
          created_at?: string
          credits: number
          id?: string
          pack_id: string
          status?: string
          stripe_checkout_session_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          amount_pence?: number
          created_at?: string
          credits?: number
          id?: string
          pack_id?: string
          status?: string
          stripe_checkout_session_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_topup_checkouts_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "ai_topup_packs"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_topup_packs: {
        Row: {
          active: boolean
          amount_pence: number
          credits: number
          currency: string
          id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount_pence: number
          credits: number
          currency?: string
          id: string
        }
        Update: {
          active?: boolean
          amount_pence?: number
          credits?: number
          currency?: string
          id?: string
        }
        Relationships: []
      }
      ai_workflows: {
        Row: {
          created_at: string
          description: string | null
          id: string
          industry_tags: string[] | null
          is_active: boolean
          name: string
          updated_at: string
          usage_count: number
          user_id: string
          workflow_steps: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          industry_tags?: string[] | null
          is_active?: boolean
          name: string
          updated_at?: string
          usage_count?: number
          user_id: string
          workflow_steps: NonNullable<Json>
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          industry_tags?: string[] | null
          is_active?: boolean
          name?: string
          updated_at?: string
          usage_count?: number
          user_id?: string
          workflow_steps?: NonNullable<Json>
        }
        Relationships: []
      }
      ai_workspaces: {
        Row: {
          blocks: NonNullable<Json>
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blocks?: NonNullable<Json>
          created_at?: string
          id?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          blocks?: NonNullable<Json>
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          id: string
          ip_address: unknown
          resource_id: string | null
          resource_type: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          id?: string
          ip_address?: unknown
          resource_id?: string | null
          resource_type: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          id?: string
          ip_address?: unknown
          resource_id?: string | null
          resource_type?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      b2b_form_submissions: {
        Row: {
          ai_analysis: Json | null
          ai_score: number | null
          company_name: string
          company_size: string | null
          contact_name: string
          created_at: string
          email: string
          id: string
          industry: string | null
          message: string
          phone: string | null
          priority: string | null
          status: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_analysis?: Json | null
          ai_score?: number | null
          company_name: string
          company_size?: string | null
          contact_name: string
          created_at?: string
          email: string
          id?: string
          industry?: string | null
          message: string
          phone?: string | null
          priority?: string | null
          status?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          ai_analysis?: Json | null
          ai_score?: number | null
          company_name?: string
          company_size?: string | null
          contact_name?: string
          created_at?: string
          email?: string
          id?: string
          industry?: string | null
          message?: string
          phone?: string | null
          priority?: string | null
          status?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      bank_accounts: {
        Row: {
          account_id: string
          account_number: string | null
          account_type: string
          available_balance: number | null
          balance: number | null
          created_at: string
          currency: string
          id: string
          is_active: boolean
          last_synced_at: string | null
          provider_id: string
          provider_name: string
          sort_code: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          account_number?: string | null
          account_type: string
          available_balance?: number | null
          balance?: number | null
          created_at?: string
          currency?: string
          id?: string
          is_active?: boolean
          last_synced_at?: string | null
          provider_id: string
          provider_name: string
          sort_code?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string
          account_number?: string | null
          account_type?: string
          available_balance?: number | null
          balance?: number | null
          created_at?: string
          currency?: string
          id?: string
          is_active?: boolean
          last_synced_at?: string | null
          provider_id?: string
          provider_name?: string
          sort_code?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      bank_transactions: {
        Row: {
          amount: number
          balance_after: number | null
          bank_account_id: string
          category: string | null
          created_at: string
          currency: string
          description: string | null
          id: string
          merchant_name: string | null
          timestamp: string
          transaction_date: string
          transaction_id: string
          transaction_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after?: number | null
          bank_account_id: string
          category?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          merchant_name?: string | null
          timestamp: string
          transaction_date: string
          transaction_id: string
          transaction_type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          balance_after?: number | null
          bank_account_id?: string
          category?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          merchant_name?: string | null
          timestamp?: string
          transaction_date?: string
          transaction_id?: string
          transaction_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_transactions_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      banking_audit_logs: {
        Row: {
          action: string
          bank_account_id: string | null
          created_at: string
          id: string
          ip_address: unknown
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          bank_account_id?: string | null
          created_at?: string
          id?: string
          ip_address?: unknown
          user_agent?: string | null
          user_id: string
        }
        Update: {
          action?: string
          bank_account_id?: string | null
          created_at?: string
          id?: string
          ip_address?: unknown
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      bills: {
        Row: {
          amount: number
          attachment_url: string | null
          bill_number: string | null
          category: string
          created_at: string
          currency: string
          description: string
          due_date: string
          id: string
          issue_date: string
          net_amount: number | null
          notes: string | null
          organization_id: string | null
          paid_date: string | null
          payment_method: string | null
          payment_reference: string | null
          status: string
          tax_point_date: string | null
          updated_at: string
          user_id: string
          vat_amount: number | null
          vat_rate: number | null
          vat_reclaimable: boolean
          vat_scheme: string
          vat_status: string
          vat_treatment: string | null
          vendor_address: string | null
          vendor_email: string | null
          vendor_name: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          attachment_url?: string | null
          bill_number?: string | null
          category?: string
          created_at?: string
          currency?: string
          description: string
          due_date: string
          id?: string
          issue_date: string
          net_amount?: number | null
          notes?: string | null
          organization_id?: string | null
          paid_date?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          status?: string
          tax_point_date?: string | null
          updated_at?: string
          user_id: string
          vat_amount?: number | null
          vat_rate?: number | null
          vat_reclaimable?: boolean
          vat_scheme?: string
          vat_status?: string
          vat_treatment?: string | null
          vendor_address?: string | null
          vendor_email?: string | null
          vendor_name: string
        }
        Update: {
          amount?: number
          attachment_url?: string | null
          bill_number?: string | null
          category?: string
          created_at?: string
          currency?: string
          description?: string
          due_date?: string
          id?: string
          issue_date?: string
          net_amount?: number | null
          notes?: string | null
          organization_id?: string | null
          paid_date?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          status?: string
          tax_point_date?: string | null
          updated_at?: string
          user_id?: string
          vat_amount?: number | null
          vat_rate?: number | null
          vat_reclaimable?: boolean
          vat_scheme?: string
          vat_status?: string
          vat_treatment?: string | null
          vendor_address?: string | null
          vendor_email?: string | null
          vendor_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "bills_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      business_insights: {
        Row: {
          confidence_score: number | null
          created_at: string
          data: NonNullable<Json>
          expires_at: string | null
          generated_at: string
          id: string
          insight_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          confidence_score?: number | null
          created_at?: string
          data: NonNullable<Json>
          expires_at?: string | null
          generated_at?: string
          id?: string
          insight_type: string
          user_id: string
        }
        Update: {
          confidence_score?: number | null
          created_at?: string
          data?: NonNullable<Json>
          expires_at?: string | null
          generated_at?: string
          id?: string
          insight_type?: string
          user_id?: string
        }
        Relationships: []
      }
      calendar_event_links: {
        Row: {
          content_hash: string
          external_event_id: string
          provider: string
          synced_at: string | null
          task_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_hash: string
          external_event_id: string
          provider?: string
          synced_at?: string | null
          task_id: string
          user_id: string
        }
        Update: {
          content_hash?: string
          external_event_id?: string
          provider?: string
          synced_at?: string | null
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_event_links_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "todos"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_feeds: {
        Row: {
          created_at: string
          enabled: boolean
          rotated_at: string | null
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          rotated_at?: string | null
          user_id: string
          version?: number
        }
        Update: {
          created_at?: string
          enabled?: boolean
          rotated_at?: string | null
          user_id?: string
          version?: number
        }
        Relationships: []
      }
      companies: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          founded_year: number | null
          id: string
          industry: string | null
          location: string | null
          logo_url: string | null
          name: string
          size: string | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          founded_year?: number | null
          id?: string
          industry?: string | null
          location?: string | null
          logo_url?: string | null
          name: string
          size?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          founded_year?: number | null
          id?: string
          industry?: string | null
          location?: string | null
          logo_url?: string | null
          name?: string
          size?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      connections: {
        Row: {
          addressee_id: string
          created_at: string
          id: string
          message: string | null
          requester_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          addressee_id: string
          created_at?: string
          id?: string
          message?: string | null
          requester_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string
          id?: string
          message?: string | null
          requester_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      crm_contacts: {
        Row: {
          company: string | null
          created_at: string
          email: string | null
          id: string
          last_contact: string | null
          name: string
          notes: string | null
          phone: string | null
          position: string | null
          source: string | null
          status: string | null
          tags: string[] | null
          updated_at: string
          user_id: string
          value: number | null
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          created_at?: string
          email?: string | null
          id?: string
          last_contact?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          position?: string | null
          source?: string | null
          status?: string | null
          tags?: string[] | null
          updated_at?: string
          user_id: string
          value?: number | null
        }
        Update: {
          company?: string | null
          created_at?: string
          email?: string | null
          id?: string
          last_contact?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          position?: string | null
          source?: string | null
          status?: string | null
          tags?: string[] | null
          updated_at?: string
          user_id?: string
          value?: number | null
        }
        Relationships: []
      }
      crm_deals: {
        Row: {
          close_date: string | null
          contact_id: string | null
          created_at: string
          currency: string | null
          id: string
          notes: string | null
          probability: number | null
          sort_order: number | null
          stage: string | null
          title: string
          updated_at: string
          user_id: string
          value: number | null
        }
        ComputedFields: never
        Insert: {
          close_date?: string | null
          contact_id?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          notes?: string | null
          probability?: number | null
          sort_order?: number | null
          stage?: string | null
          title: string
          updated_at?: string
          user_id: string
          value?: number | null
        }
        Update: {
          close_date?: string | null
          contact_id?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          notes?: string | null
          probability?: number | null
          sort_order?: number | null
          stage?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_deals_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "crm_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      data_rights_requests: {
        Row: {
          created_at: string
          finished_at: string | null
          id: string
          kind: string
          organization_id: string | null
          reason: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          finished_at?: string | null
          id?: string
          kind: string
          organization_id?: string | null
          reason?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          finished_at?: string | null
          id?: string
          kind?: string
          organization_id?: string | null
          reason?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      demo_readonly_users: {
        Row: {
          created_at: string
          label: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          label?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          label?: string | null
          user_id?: string
        }
        Relationships: []
      }
      document_email_log: {
        Row: {
          created_at: string
          document_id: string
          document_kind: string
          error_stage: string | null
          id: string
          provider_reply: string | null
          recipient_domain: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_id: string
          document_kind: string
          error_stage?: string | null
          id?: string
          provider_reply?: string | null
          recipient_domain?: string | null
          status: string
          user_id: string
        }
        Update: {
          created_at?: string
          document_id?: string
          document_kind?: string
          error_stage?: string | null
          id?: string
          provider_reply?: string | null
          recipient_domain?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      documents: {
        Row: {
          category: string
          created_at: string | null
          description: string | null
          file_name: string | null
          file_size: number | null
          file_url: string | null
          id: string
          is_public: boolean
          preview_url: string | null
          price: number | null
          subcategory: string | null
          tags: string[] | null
          thumbnail_url: string | null
          title: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string | null
          description?: string | null
          file_name?: string | null
          file_size?: number | null
          file_url?: string | null
          id?: string
          is_public?: boolean
          preview_url?: string | null
          price?: number | null
          subcategory?: string | null
          tags?: string[] | null
          thumbnail_url?: string | null
          title: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string | null
          description?: string | null
          file_name?: string | null
          file_size?: number | null
          file_url?: string | null
          id?: string
          is_public?: boolean
          preview_url?: string | null
          price?: number | null
          subcategory?: string | null
          tags?: string[] | null
          thumbnail_url?: string | null
          title?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      email_optouts: {
        Row: {
          created_at: string
          scope: string
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          scope: string
          source?: string
          user_id: string
        }
        Update: {
          created_at?: string
          scope?: string
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          date: string
          description: string
          id: string
          net_amount: number | null
          organization_id: string | null
          receipt_url: string | null
          status: string | null
          supplier_id: string | null
          tax_point_date: string | null
          updated_at: string
          user_id: string
          vat_amount: number | null
          vat_rate: number | null
          vat_reclaimable: boolean
          vat_scheme: string
          vat_status: string
          vat_treatment: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: string
          created_at?: string
          date: string
          description: string
          id?: string
          net_amount?: number | null
          organization_id?: string | null
          receipt_url?: string | null
          status?: string | null
          supplier_id?: string | null
          tax_point_date?: string | null
          updated_at?: string
          user_id: string
          vat_amount?: number | null
          vat_rate?: number | null
          vat_reclaimable?: boolean
          vat_scheme?: string
          vat_status?: string
          vat_treatment?: string | null
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          date?: string
          description?: string
          id?: string
          net_amount?: number | null
          organization_id?: string | null
          receipt_url?: string | null
          status?: string | null
          supplier_id?: string | null
          tax_point_date?: string | null
          updated_at?: string
          user_id?: string
          vat_amount?: number | null
          vat_rate?: number | null
          vat_reclaimable?: boolean
          vat_scheme?: string
          vat_status?: string
          vat_treatment?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_requests: {
        Row: {
          admin_response: string | null
          category: string
          created_at: string
          description: string
          id: string
          priority: string
          status: string
          title: string
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_response?: string | null
          category: string
          created_at?: string
          description: string
          id?: string
          priority?: string
          status?: string
          title: string
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_response?: string | null
          category?: string
          created_at?: string
          description?: string
          id?: string
          priority?: string
          status?: string
          title?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      forum_posts: {
        Row: {
          category: Database["public"]["Enums"]["business_category"]
          content: string
          created_at: string
          id: string
          is_pinned: boolean
          last_reply_at: string | null
          reply_count: number
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: Database["public"]["Enums"]["business_category"]
          content: string
          created_at?: string
          id?: string
          is_pinned?: boolean
          last_reply_at?: string | null
          reply_count?: number
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: Database["public"]["Enums"]["business_category"]
          content?: string
          created_at?: string
          id?: string
          is_pinned?: boolean
          last_reply_at?: string | null
          reply_count?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      forum_replies: {
        Row: {
          content: string
          created_at: string
          id: string
          post_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          post_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          post_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_replies_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "forum_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      free_tool_items: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          id: string
          name: string
          tool: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          name: string
          tool: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          name?: string
          tool?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      hmrc_audit_log: {
        Row: {
          company_id: string
          created_at: string
          environment: string | null
          event: string
          id: number
          reason: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          environment?: string | null
          event: string
          id?: never
          reason?: string | null
          user_id?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          environment?: string | null
          event?: string
          id?: never
          reason?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      hmrc_connections: {
        Row: {
          access_token_enc: string | null
          company_id: string
          connected_at: string | null
          connected_by: string | null
          environment: string
          expires_at: string | null
          id: string
          refresh_lock_until: string | null
          refresh_token_enc: string | null
          scopes: string[]
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token_enc?: string | null
          company_id: string
          connected_at?: string | null
          connected_by?: string | null
          environment: string
          expires_at?: string | null
          id?: string
          refresh_lock_until?: string | null
          refresh_token_enc?: string | null
          scopes?: string[]
          status: string
          updated_at?: string
        }
        Update: {
          access_token_enc?: string | null
          company_id?: string
          connected_at?: string | null
          connected_by?: string | null
          environment?: string
          expires_at?: string | null
          id?: string
          refresh_lock_until?: string | null
          refresh_token_enc?: string | null
          scopes?: string[]
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hmrc_connections_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hmrc_oauth_states: {
        Row: {
          company_id: string
          created_at: string
          environment: string
          expires_at: string
          id: string
          state_hash: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          environment: string
          expires_at?: string
          id?: string
          state_hash: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          environment?: string
          expires_at?: string
          id?: string
          state_hash?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hmrc_oauth_states_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hmrc_p0_backup: {
        Row: {
          acl: string | null
          def: string | null
          kind: string
          name: string
        }
        ComputedFields: never
        Insert: {
          acl?: string | null
          def?: string | null
          kind: string
          name: string
        }
        Update: {
          acl?: string | null
          def?: string | null
          kind?: string
          name?: string
        }
        Relationships: []
      }
      hmrc_settings: {
        Row: {
          auto_submit_vat: boolean | null
          client_id: string | null
          client_secret: string | null
          company_name: string | null
          company_number: string | null
          created_at: string | null
          email_notifications: boolean | null
          id: string
          organization_id: string | null
          paye_reference: string | null
          redirect_uri: string | null
          reminder_days: number | null
          sandbox_mode: boolean | null
          updated_at: string | null
          user_id: string
          utr: string | null
          vat_number: string | null
        }
        ComputedFields: never
        Insert: {
          auto_submit_vat?: boolean | null
          client_id?: string | null
          client_secret?: string | null
          company_name?: string | null
          company_number?: string | null
          created_at?: string | null
          email_notifications?: boolean | null
          id?: string
          organization_id?: string | null
          paye_reference?: string | null
          redirect_uri?: string | null
          reminder_days?: number | null
          sandbox_mode?: boolean | null
          updated_at?: string | null
          user_id: string
          utr?: string | null
          vat_number?: string | null
        }
        Update: {
          auto_submit_vat?: boolean | null
          client_id?: string | null
          client_secret?: string | null
          company_name?: string | null
          company_number?: string | null
          created_at?: string | null
          email_notifications?: boolean | null
          id?: string
          organization_id?: string | null
          paye_reference?: string | null
          redirect_uri?: string | null
          reminder_days?: number | null
          sandbox_mode?: boolean | null
          updated_at?: string | null
          user_id?: string
          utr?: string | null
          vat_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hmrc_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hmrc_submission_logs: {
        Row: {
          created_at: string | null
          error_message: string | null
          id: string
          organization_id: string | null
          period: string | null
          request_payload: Json | null
          response_data: Json | null
          status: string
          submission_id: string | null
          submission_type: string
          submitted_at: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          error_message?: string | null
          id?: string
          organization_id?: string | null
          period?: string | null
          request_payload?: Json | null
          response_data?: Json | null
          status?: string
          submission_id?: string | null
          submission_type: string
          submitted_at?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          error_message?: string | null
          id?: string
          organization_id?: string | null
          period?: string | null
          request_payload?: Json | null
          response_data?: Json | null
          status?: string
          submission_id?: string | null
          submission_type?: string
          submitted_at?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hmrc_submission_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      hmrc_vat_submissions: {
        Row: {
          charge_ref_number: string | null
          completed_at: string | null
          environment: string
          error_code: string | null
          error_message: string | null
          figures: NonNullable<Json>
          figures_hash: string
          form_bundle_number: string | null
          http_status: number | null
          id: string
          organization_id: string
          payment_indicator: string | null
          period_end: string
          period_key: string
          period_start: string
          processing_date: string | null
          request_id: string
          status: string
          submitted_at: string
          submitted_by: string
          submitted_by_name: string | null
          test_scenario: string | null
          vrn_last3: string | null
        }
        ComputedFields: never
        Insert: {
          charge_ref_number?: string | null
          completed_at?: string | null
          environment?: string
          error_code?: string | null
          error_message?: string | null
          figures: NonNullable<Json>
          figures_hash: string
          form_bundle_number?: string | null
          http_status?: number | null
          id?: string
          organization_id: string
          payment_indicator?: string | null
          period_end: string
          period_key: string
          period_start: string
          processing_date?: string | null
          request_id: string
          status?: string
          submitted_at?: string
          submitted_by: string
          submitted_by_name?: string | null
          test_scenario?: string | null
          vrn_last3?: string | null
        }
        Update: {
          charge_ref_number?: string | null
          completed_at?: string | null
          environment?: string
          error_code?: string | null
          error_message?: string | null
          figures?: NonNullable<Json>
          figures_hash?: string
          form_bundle_number?: string | null
          http_status?: number | null
          id?: string
          organization_id?: string
          payment_indicator?: string | null
          period_end?: string
          period_key?: string
          period_start?: string
          processing_date?: string | null
          request_id?: string
          status?: string
          submitted_at?: string
          submitted_by?: string
          submitted_by_name?: string | null
          test_scenario?: string | null
          vrn_last3?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hmrc_vat_submissions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_audit_logs: {
        Row: {
          action: string
          created_at: string
          id: string
          integration_name: string
          ip_address: unknown
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          integration_name: string
          ip_address?: unknown
          user_agent?: string | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          integration_name?: string
          ip_address?: unknown
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      integration_settings: {
        Row: {
          created_at: string
          id: string
          integration_name: string
          is_enabled: boolean | null
          settings: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          integration_name: string
          is_enabled?: boolean | null
          settings?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          integration_name?: string
          is_enabled?: boolean | null
          settings?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      invoices: {
        Row: {
          archived_at: string | null
          client_address: string | null
          client_email: string | null
          client_name: string | null
          company_address: string | null
          company_name: string | null
          created_at: string
          currency: string | null
          due_date: string | null
          id: string
          invoice_number: string
          items: Json | null
          logo_url: string | null
          notes: string | null
          organization_id: string | null
          paid_at: string | null
          status: string | null
          subtotal: number | null
          tax_amount: number | null
          tax_point_date: string | null
          tax_rate: number | null
          total_amount: number | null
          updated_at: string
          user_id: string
          vat_scheme: string
          vat_status: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_address?: string | null
          client_email?: string | null
          client_name?: string | null
          company_address?: string | null
          company_name?: string | null
          created_at?: string
          currency?: string | null
          due_date?: string | null
          id?: string
          invoice_number: string
          items?: Json | null
          logo_url?: string | null
          notes?: string | null
          organization_id?: string | null
          paid_at?: string | null
          status?: string | null
          subtotal?: number | null
          tax_amount?: number | null
          tax_point_date?: string | null
          tax_rate?: number | null
          total_amount?: number | null
          updated_at?: string
          user_id: string
          vat_scheme?: string
          vat_status?: string
        }
        Update: {
          archived_at?: string | null
          client_address?: string | null
          client_email?: string | null
          client_name?: string | null
          company_address?: string | null
          company_name?: string | null
          created_at?: string
          currency?: string | null
          due_date?: string | null
          id?: string
          invoice_number?: string
          items?: Json | null
          logo_url?: string | null
          notes?: string | null
          organization_id?: string | null
          paid_at?: string | null
          status?: string | null
          subtotal?: number | null
          tax_amount?: number | null
          tax_point_date?: string | null
          tax_rate?: number | null
          total_amount?: number | null
          updated_at?: string
          user_id?: string
          vat_scheme?: string
          vat_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      job_postings: {
        Row: {
          application_url: string | null
          benefits: string[] | null
          company_id: string | null
          created_at: string
          description: string
          id: string
          is_active: boolean | null
          job_type: string | null
          location: string | null
          posted_by: string
          requirements: string[] | null
          salary_range: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          application_url?: string | null
          benefits?: string[] | null
          company_id?: string | null
          created_at?: string
          description: string
          id?: string
          is_active?: boolean | null
          job_type?: string | null
          location?: string | null
          posted_by: string
          requirements?: string[] | null
          salary_range?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          application_url?: string | null
          benefits?: string[] | null
          company_id?: string | null
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean | null
          job_type?: string | null
          location?: string | null
          posted_by?: string
          requirements?: string[] | null
          salary_range?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_postings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entries: {
        Row: {
          entry_date: string
          id: string
          idempotency_key: string | null
          memo: string
          organization_id: string
          posted_at: string
          posted_by: string
          posted_by_name: string | null
          reason: string | null
          reverses_entry_id: string | null
          source_id: string | null
          source_type: string
        }
        ComputedFields: never
        Insert: {
          entry_date: string
          id?: string
          idempotency_key?: string | null
          memo: string
          organization_id: string
          posted_at?: string
          posted_by: string
          posted_by_name?: string | null
          reason?: string | null
          reverses_entry_id?: string | null
          source_id?: string | null
          source_type: string
        }
        Update: {
          entry_date?: string
          id?: string
          idempotency_key?: string | null
          memo?: string
          organization_id?: string
          posted_at?: string
          posted_by?: string
          posted_by_name?: string | null
          reason?: string | null
          reverses_entry_id?: string | null
          source_id?: string | null
          source_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_entries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_reverses_entry_id_fkey"
            columns: ["reverses_entry_id"]
            isOneToOne: true
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_lines: {
        Row: {
          account_id: string
          credit: number
          debit: number
          description: string | null
          entry_id: string
          id: string
          line_no: number
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          credit?: number
          debit?: number
          description?: string | null
          entry_id: string
          id?: string
          line_no: number
          organization_id: string
        }
        Update: {
          account_id?: string
          credit?: number
          debit?: number
          description?: string | null
          entry_id?: string
          id?: string
          line_no?: number
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "ledger_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_lines_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_lines_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_accounts: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          is_system: boolean
          name: string
          normal_side: string
          organization_id: string
          parent_id: string | null
          system_key: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_system?: boolean
          name: string
          normal_side: string
          organization_id: string
          parent_id?: string | null
          system_key?: string | null
          type: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_system?: boolean
          name?: string
          normal_side?: string
          organization_id?: string
          parent_id?: string | null
          system_key?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_accounts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_accounts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "ledger_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_auto_settings: {
        Row: {
          bills_enabled: boolean
          enabled_at: string | null
          enabled_by: string | null
          invoices_enabled: boolean
          organization_id: string
          updated_at: string
          vat_registered: boolean
          vat_registered_from: string | null
        }
        ComputedFields: never
        Insert: {
          bills_enabled?: boolean
          enabled_at?: string | null
          enabled_by?: string | null
          invoices_enabled?: boolean
          organization_id: string
          updated_at?: string
          vat_registered?: boolean
          vat_registered_from?: string | null
        }
        Update: {
          bills_enabled?: boolean
          enabled_at?: string | null
          enabled_by?: string | null
          invoices_enabled?: boolean
          organization_id?: string
          updated_at?: string
          vat_registered?: boolean
          vat_registered_from?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ledger_auto_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_bank_accounts: {
        Row: {
          created_at: string
          created_by: string | null
          currency: string
          id: string
          is_active: boolean
          last4: string | null
          ledger_account_id: string
          name: string
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          is_active?: boolean
          last4?: string | null
          ledger_account_id: string
          name: string
          organization_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          is_active?: boolean
          last4?: string | null
          ledger_account_id?: string
          name?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_bank_accounts_ledger_account_id_fkey"
            columns: ["ledger_account_id"]
            isOneToOne: false
            referencedRelation: "ledger_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_bank_accounts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_bank_imports: {
        Row: {
          bank_account_id: string
          created_at: string
          file_hash: string
          file_name: string | null
          first_date: string
          id: string
          imported_by: string | null
          last_date: string
          newest_first: boolean
          organization_id: string
          row_count: number
        }
        ComputedFields: never
        Insert: {
          bank_account_id: string
          created_at?: string
          file_hash: string
          file_name?: string | null
          first_date: string
          id?: string
          imported_by?: string | null
          last_date: string
          newest_first?: boolean
          organization_id: string
          row_count: number
        }
        Update: {
          bank_account_id?: string
          created_at?: string
          file_hash?: string
          file_name?: string | null
          first_date?: string
          id?: string
          imported_by?: string | null
          last_date?: string
          newest_first?: boolean
          organization_id?: string
          row_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "lbi_account"
            columns: ["bank_account_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "ledger_bank_accounts"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "ledger_bank_imports_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_bank_lines: {
        Row: {
          amount_pence: number
          balance_pence: number | null
          bank_account_id: string
          created_at: string
          dedupe_hash: string
          description: string
          external_ref: string | null
          id: string
          ignore_reason: string | null
          import_id: string
          line_date: string
          match_kind: string | null
          matched_at: string | null
          matched_by: string | null
          matched_posting_id: string | null
          organization_id: string
          posted_account_id: string | null
          posted_at: string | null
          posted_by: string | null
          posted_entry_id: string | null
          row_no: number
          status: string
        }
        ComputedFields: never
        Insert: {
          amount_pence: number
          balance_pence?: number | null
          bank_account_id: string
          created_at?: string
          dedupe_hash: string
          description: string
          external_ref?: string | null
          id?: string
          ignore_reason?: string | null
          import_id: string
          line_date: string
          match_kind?: string | null
          matched_at?: string | null
          matched_by?: string | null
          matched_posting_id?: string | null
          organization_id: string
          posted_account_id?: string | null
          posted_at?: string | null
          posted_by?: string | null
          posted_entry_id?: string | null
          row_no: number
          status?: string
        }
        Update: {
          amount_pence?: number
          balance_pence?: number | null
          bank_account_id?: string
          created_at?: string
          dedupe_hash?: string
          description?: string
          external_ref?: string | null
          id?: string
          ignore_reason?: string | null
          import_id?: string
          line_date?: string
          match_kind?: string | null
          matched_at?: string | null
          matched_by?: string | null
          matched_posting_id?: string | null
          organization_id?: string
          posted_account_id?: string | null
          posted_at?: string | null
          posted_by?: string | null
          posted_entry_id?: string | null
          row_no?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "lbl_account"
            columns: ["bank_account_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "ledger_bank_accounts"
            referencedColumns: ["id", "organization_id"]
          },
          {
            foreignKeyName: "lbl_import"
            columns: ["import_id", "organization_id", "bank_account_id"]
            isOneToOne: false
            referencedRelation: "ledger_bank_imports"
            referencedColumns: ["id", "organization_id", "bank_account_id"]
          },
          {
            foreignKeyName: "lbl_posted_account"
            columns: ["posted_account_id"]
            isOneToOne: false
            referencedRelation: "ledger_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lbl_posted_entry_fk"
            columns: ["posted_entry_id"]
            isOneToOne: true
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_bank_lines_matched_posting_id_fkey"
            columns: ["matched_posting_id"]
            isOneToOne: false
            referencedRelation: "ledger_postings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_bank_lines_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_category_map: {
        Row: {
          account_id: string | null
          category_key: string
          created_at: string
          is_default: boolean
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          category_key: string
          created_at?: string
          is_default?: boolean
          organization_id: string
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          category_key?: string
          created_at?: string
          is_default?: boolean
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_category_map_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "ledger_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_category_map_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_post_issues: {
        Row: {
          created_at: string
          id: string
          kind: string
          organization_id: string
          reason_code: string
          resolved_at: string | null
          source_id: string
          source_label: string | null
          source_table: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          organization_id: string
          reason_code: string
          resolved_at?: string | null
          source_id: string
          source_label?: string | null
          source_table: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          organization_id?: string
          reason_code?: string
          resolved_at?: string | null
          source_id?: string
          source_label?: string | null
          source_table?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_post_issues_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_post_queue: {
        Row: {
          attempts: number
          enqueued_at: string
          id: number
          last_error: string | null
          organization_id: string
          source_id: string
          source_table: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          enqueued_at?: string
          id?: never
          last_error?: string | null
          organization_id: string
          source_id: string
          source_table: string
        }
        Update: {
          attempts?: number
          enqueued_at?: string
          id?: never
          last_error?: string | null
          organization_id?: string
          source_id?: string
          source_table?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_post_queue_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_postings: {
        Row: {
          created_at: string
          entry_id: string
          id: string
          kind: string
          organization_id: string
          reversal_entry_id: string | null
          reversed_at: string | null
          reversed_how: string | null
          source_id: string
          source_label: string | null
          source_table: string
          version_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_id: string
          id?: string
          kind: string
          organization_id: string
          reversal_entry_id?: string | null
          reversed_at?: string | null
          reversed_how?: string | null
          source_id: string
          source_label?: string | null
          source_table: string
          version_hash: string
        }
        Update: {
          created_at?: string
          entry_id?: string
          id?: string
          kind?: string
          organization_id?: string
          reversal_entry_id?: string | null
          reversed_at?: string | null
          reversed_how?: string | null
          source_id?: string
          source_label?: string | null
          source_table?: string
          version_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_postings_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: true
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_postings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_postings_reversal_entry_id_fkey"
            columns: ["reversal_entry_id"]
            isOneToOne: true
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_settings: {
        Row: {
          base_currency: string
          created_at: string
          created_by: string | null
          financial_year_end_day: number | null
          financial_year_end_month: number | null
          locked_through: string | null
          opening_mode: string
          organization_id: string
          start_date: string
        }
        ComputedFields: never
        Insert: {
          base_currency?: string
          created_at?: string
          created_by?: string | null
          financial_year_end_day?: number | null
          financial_year_end_month?: number | null
          locked_through?: string | null
          opening_mode: string
          organization_id: string
          start_date: string
        }
        Update: {
          base_currency?: string
          created_at?: string
          created_by?: string | null
          financial_year_end_day?: number | null
          financial_year_end_month?: number | null
          locked_through?: string | null
          opening_mode?: string
          organization_id?: string
          start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_audiences: {
        Row: {
          archived_at: string | null
          created_at: string
          filter: NonNullable<Json>
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          filter?: NonNullable<Json>
          id?: string
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          filter?: NonNullable<Json>
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      marketing_campaigns: {
        Row: {
          archived_at: string | null
          audience_id: string | null
          channel: string
          contact_ids: string[]
          content: string | null
          created_at: string
          end_date: string | null
          id: string
          name: string
          objective: string | null
          start_date: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          audience_id?: string | null
          channel?: string
          contact_ids?: string[]
          content?: string | null
          created_at?: string
          end_date?: string | null
          id?: string
          name: string
          objective?: string | null
          start_date?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          audience_id?: string | null
          channel?: string
          contact_ids?: string[]
          content?: string | null
          created_at?: string
          end_date?: string | null
          id?: string
          name?: string
          objective?: string | null
          start_date?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_campaigns_audience_id_fkey"
            columns: ["audience_id"]
            isOneToOne: false
            referencedRelation: "marketing_audiences"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_consents: {
        Row: {
          consent_text_version: string
          consented: boolean
          consented_at: string | null
          source: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consent_text_version: string
          consented: boolean
          consented_at?: string | null
          source: string
          updated_at?: string
          user_id: string
        }
        Update: {
          consent_text_version?: string
          consented?: boolean
          consented_at?: string | null
          source?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      marketing_content_items: {
        Row: {
          archived_at: string | null
          campaign_id: string | null
          channel: string | null
          created_at: string
          id: string
          planned_for: string | null
          title: string
          todo_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          campaign_id?: string | null
          channel?: string | null
          created_at?: string
          id?: string
          planned_for?: string | null
          title: string
          todo_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          campaign_id?: string | null
          channel?: string | null
          created_at?: string
          id?: string
          planned_for?: string | null
          title?: string
          todo_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_content_items_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_content_items_todo_id_fkey"
            columns: ["todo_id"]
            isOneToOne: true
            referencedRelation: "todos"
            referencedColumns: ["id"]
          },
        ]
      }
      master_access: {
        Row: {
          granted_at: string
          granted_by: string | null
          note: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          granted_by?: string | null
          note?: string | null
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          note?: string | null
          user_id?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          content: string
          created_at: string
          id: string
          read_at: string | null
          receiver_id: string
          sender_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          read_at?: string | null
          receiver_id: string
          sender_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          read_at?: string | null
          receiver_id?: string
          sender_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      news_articles: {
        Row: {
          category: string | null
          content: string | null
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          link: string
          published_at: string | null
          source: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          content?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          link: string
          published_at?: string | null
          source?: string
          title: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          content?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          link?: string
          published_at?: string | null
          source?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      note_categories: {
        Row: {
          color: string | null
          created_at: string | null
          description: string | null
          id: string
          name: string
          order: number | null
          parent_id: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
          order?: number | null
          parent_id?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          color?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
          order?: number | null
          parent_id?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "note_categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "note_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      notes: {
        Row: {
          category_id: string | null
          checklist: Json | null
          color: string | null
          content: string | null
          created_at: string | null
          format: string | null
          id: string
          is_archived: boolean | null
          is_favorite: boolean | null
          is_pinned: boolean | null
          is_template: boolean | null
          reminder_date: string | null
          tags: string[] | null
          template_name: string | null
          title: string
          updated_at: string | null
          user_id: string
          view_count: number | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          checklist?: Json | null
          color?: string | null
          content?: string | null
          created_at?: string | null
          format?: string | null
          id?: string
          is_archived?: boolean | null
          is_favorite?: boolean | null
          is_pinned?: boolean | null
          is_template?: boolean | null
          reminder_date?: string | null
          tags?: string[] | null
          template_name?: string | null
          title: string
          updated_at?: string | null
          user_id: string
          view_count?: number | null
        }
        Update: {
          category_id?: string | null
          checklist?: Json | null
          color?: string | null
          content?: string | null
          created_at?: string | null
          format?: string | null
          id?: string
          is_archived?: boolean | null
          is_favorite?: boolean | null
          is_pinned?: boolean | null
          is_template?: boolean | null
          reminder_date?: string | null
          tags?: string[] | null
          template_name?: string | null
          title?: string
          updated_at?: string | null
          user_id?: string
          view_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "notes_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "note_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_logs: {
        Row: {
          created_at: string
          email_id: string | null
          email_sent: boolean
          error_message: string | null
          id: string
          metadata: Json | null
          notification_type: string
          project_id: string | null
          task_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_id?: string | null
          email_sent?: boolean
          error_message?: string | null
          id?: string
          metadata?: Json | null
          notification_type: string
          project_id?: string | null
          task_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          email_id?: string | null
          email_sent?: boolean
          error_message?: string | null
          id?: string
          metadata?: Json | null
          notification_type?: string
          project_id?: string | null
          task_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      notification_type_prefs: {
        Row: {
          in_app: boolean
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          in_app?: boolean
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          in_app?: boolean
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string | null
          dedupe_key: string | null
          id: string
          link: string | null
          message: string
          read: boolean | null
          title: string
          type: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          dedupe_key?: string | null
          id?: string
          link?: string | null
          message: string
          read?: boolean | null
          title: string
          type?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          dedupe_key?: string | null
          id?: string
          link?: string | null
          message?: string
          read?: boolean | null
          title?: string
          type?: string | null
          user_id?: string
        }
        Relationships: []
      }
      onboarding_email_outbox: {
        Row: {
          accepted_at: string | null
          attempts: number
          created_at: string
          dedupe_key: string
          id: string
          invitation_id: string
          kind: string
          last_error: string | null
          locked_until: string | null
          next_attempt_at: string
          organization_id: string
          provider_reply: string | null
          recipient_email: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          attempts?: number
          created_at?: string
          dedupe_key: string
          id?: string
          invitation_id: string
          kind: string
          last_error?: string | null
          locked_until?: string | null
          next_attempt_at?: string
          organization_id: string
          provider_reply?: string | null
          recipient_email: string
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          attempts?: number
          created_at?: string
          dedupe_key?: string
          id?: string
          invitation_id?: string
          kind?: string
          last_error?: string | null
          locked_until?: string | null
          next_attempt_at?: string
          organization_id?: string
          provider_reply?: string | null
          recipient_email?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_email_outbox_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_billing: {
        Row: {
          billing_user_id: string
          note: string | null
          organization_id: string
          set_at: string
          set_by: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          billing_user_id: string
          note?: string | null
          organization_id: string
          set_at?: string
          set_by?: string | null
          source: string
        }
        Update: {
          billing_user_id?: string
          note?: string | null
          organization_id?: string
          set_at?: string
          set_by?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_billing_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          expires_at: string | null
          id: string
          invited_by: string | null
          organization_id: string | null
          revoked_at: string | null
          role: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email: string
          expires_at?: string | null
          id?: string
          invited_by?: string | null
          organization_id?: string | null
          revoked_at?: string | null
          role?: string | null
          token: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string
          expires_at?: string | null
          id?: string
          invited_by?: string | null
          organization_id?: string | null
          revoked_at?: string | null
          role?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          id: string
          invited_by: string | null
          is_active: boolean | null
          joined_at: string | null
          organization_id: string | null
          permissions: Json | null
          role: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          invited_by?: string | null
          is_active?: boolean | null
          joined_at?: string | null
          organization_id?: string | null
          permissions?: Json | null
          role?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          invited_by?: string | null
          is_active?: boolean | null
          joined_at?: string | null
          organization_id?: string | null
          permissions?: Json | null
          role?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_region: {
        Row: {
          country_code: string
          organization_id: string
          sales_tax_default: boolean
          updated_at: string
          updated_by: string | null
          us_local_rate: number
          us_state: string | null
        }
        ComputedFields: never
        Insert: {
          country_code: string
          organization_id: string
          sales_tax_default?: boolean
          updated_at?: string
          updated_by?: string | null
          us_local_rate?: number
          us_state?: string | null
        }
        Update: {
          country_code?: string
          organization_id?: string
          sales_tax_default?: boolean
          updated_at?: string
          updated_by?: string | null
          us_local_rate?: number
          us_state?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_region_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          closed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean | null
          logo_url: string | null
          name: string
          settings: Json | null
          slug: string
          status: string
          subscription_tier: string | null
          suspended_at: string | null
          suspension_reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          logo_url?: string | null
          name: string
          settings?: Json | null
          slug: string
          status?: string
          subscription_tier?: string | null
          suspended_at?: string | null
          suspension_reason?: string | null
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          logo_url?: string | null
          name?: string
          settings?: Json | null
          slug?: string
          status?: string
          subscription_tier?: string | null
          suspended_at?: string | null
          suspension_reason?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      outgoings: {
        Row: {
          amount: number
          category: string
          created_at: string
          frequency: string
          id: string
          is_active: boolean | null
          name: string
          next_payment_date: string
          supplier_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: string
          created_at?: string
          frequency: string
          id?: string
          is_active?: boolean | null
          name: string
          next_payment_date: string
          supplier_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          frequency?: string
          id?: string
          is_active?: boolean | null
          name?: string
          next_payment_date?: string
          supplier_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "outgoings_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_audit_logs: {
        Row: {
          action: string
          admin_user_id: string | null
          created_at: string
          id: string
          ip_address: unknown
          payment_id: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_user_id?: string | null
          created_at?: string
          id?: string
          ip_address?: unknown
          payment_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          admin_user_id?: string | null
          created_at?: string
          id?: string
          ip_address?: unknown
          payment_id?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      payment_notifications: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          notification_type: string
          payment_id: string | null
          recipient: string
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          notification_type: string
          payment_id?: string | null
          recipient: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          notification_type?: string
          payment_id?: string | null
          recipient?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_notifications_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          company_name: string | null
          contact_number: string | null
          created_at: string
          currency: string
          customer_email: string
          customer_name: string | null
          id: string
          item_name: string
          metadata: Json | null
          payment_method: string | null
          status: string
          stripe_customer_id: string | null
          stripe_payment_intent_id: string | null
          stripe_session_id: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          company_name?: string | null
          contact_number?: string | null
          created_at?: string
          currency?: string
          customer_email: string
          customer_name?: string | null
          id?: string
          item_name: string
          metadata?: Json | null
          payment_method?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_session_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          amount?: number
          company_name?: string | null
          contact_number?: string | null
          created_at?: string
          currency?: string
          customer_email?: string
          customer_name?: string | null
          id?: string
          item_name?: string
          metadata?: Json | null
          payment_method?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_session_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      payroll_employees: {
        Row: {
          annual_salary: number
          created_at: string
          first_name: string
          id: string
          is_active: boolean
          last_name: string
          ni_category: string
          ni_number: string
          pay_frequency: string
          tax_code: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          annual_salary?: number
          created_at?: string
          first_name: string
          id?: string
          is_active?: boolean
          last_name: string
          ni_category?: string
          ni_number: string
          pay_frequency?: string
          tax_code?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          annual_salary?: number
          created_at?: string
          first_name?: string
          id?: string
          is_active?: boolean
          last_name?: string
          ni_category?: string
          ni_number?: string
          pay_frequency?: string
          tax_code?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      payroll_run_items: {
        Row: {
          created_at: string
          employee_id: string
          gross_pay: number
          id: string
          net_pay: number
          ni_deduction: number
          run_id: string
          tax_deduction: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          gross_pay?: number
          id?: string
          net_pay?: number
          ni_deduction?: number
          run_id: string
          tax_deduction?: number
        }
        Update: {
          created_at?: string
          employee_id?: string
          gross_pay?: number
          id?: string
          net_pay?: number
          ni_deduction?: number
          run_id?: string
          tax_deduction?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_run_items_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "payroll_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_run_items_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_runs: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          pay_date: string
          period: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          pay_date: string
          period: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          pay_date?: string
          period?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      payroll_submissions: {
        Row: {
          id: string
          reference_number: string | null
          run_id: string
          status: string
          submission_type: string
          submitted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          reference_number?: string | null
          run_id: string
          status?: string
          submission_type: string
          submitted_at?: string
          user_id: string
        }
        Update: {
          id?: string
          reference_number?: string | null
          run_id?: string
          status?: string
          submission_type?: string
          submitted_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_submissions_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      phase12_subscribers_backup: {
        Row: {
          ai_credits_limit: number | null
          ai_credits_remaining: number | null
          ai_credits_reset_date: string | null
          billing_interval: string | null
          cancel_at_period_end: boolean | null
          canceled_at: string | null
          created_at: string | null
          current_period_end: string | null
          current_period_start: string | null
          email: string | null
          id: string | null
          payment_status: string | null
          plan_key: string | null
          saved_at: string | null
          stripe_customer_id: string | null
          stripe_price_id: string | null
          stripe_state_at: number | null
          stripe_subscription_id: string | null
          subscribed: boolean | null
          subscription_end: string | null
          subscription_status: string | null
          subscription_tier: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_credits_limit?: number | null
          ai_credits_remaining?: number | null
          ai_credits_reset_date?: string | null
          billing_interval?: string | null
          cancel_at_period_end?: boolean | null
          canceled_at?: string | null
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          email?: string | null
          id?: string | null
          payment_status?: string | null
          plan_key?: string | null
          saved_at?: string | null
          stripe_customer_id?: string | null
          stripe_price_id?: string | null
          stripe_state_at?: number | null
          stripe_subscription_id?: string | null
          subscribed?: boolean | null
          subscription_end?: string | null
          subscription_status?: string | null
          subscription_tier?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          ai_credits_limit?: number | null
          ai_credits_remaining?: number | null
          ai_credits_reset_date?: string | null
          billing_interval?: string | null
          cancel_at_period_end?: boolean | null
          canceled_at?: string | null
          created_at?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          email?: string | null
          id?: string | null
          payment_status?: string | null
          plan_key?: string | null
          saved_at?: string | null
          stripe_customer_id?: string | null
          stripe_price_id?: string | null
          stripe_state_at?: number | null
          stripe_subscription_id?: string | null
          subscribed?: boolean | null
          subscription_end?: string | null
          subscription_status?: string | null
          subscription_tier?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      phase12_trial_flags_backup: {
        Row: {
          id: string
          is_trial_active: boolean | null
          saved_at: string
          trial_expired: boolean | null
        }
        ComputedFields: never
        Insert: {
          id: string
          is_trial_active?: boolean | null
          saved_at?: string
          trial_expired?: boolean | null
        }
        Update: {
          id?: string
          is_trial_active?: boolean | null
          saved_at?: string
          trial_expired?: boolean | null
        }
        Relationships: []
      }
      phase25_mfa_guard_log: {
        Row: {
          applied_at: string
          fn: string
          kind: string
          new_md5: string
          old_md5: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string
          fn: string
          kind: string
          new_md5: string
          old_md5: string
        }
        Update: {
          applied_at?: string
          fn?: string
          kind?: string
          new_md5?: string
          old_md5?: string
        }
        Relationships: []
      }
      phase31_backup: {
        Row: {
          acl: string | null
          cmd: string | null
          kind: string
          name: string
          permissive: string | null
          privs: string[] | null
          qual: string | null
          roles: string[] | null
          saved_at: string
          with_check: string | null
        }
        ComputedFields: never
        Insert: {
          acl?: string | null
          cmd?: string | null
          kind: string
          name: string
          permissive?: string | null
          privs?: string[] | null
          qual?: string | null
          roles?: string[] | null
          saved_at?: string
          with_check?: string | null
        }
        Update: {
          acl?: string | null
          cmd?: string | null
          kind?: string
          name?: string
          permissive?: string | null
          privs?: string[] | null
          qual?: string | null
          roles?: string[] | null
          saved_at?: string
          with_check?: string | null
        }
        Relationships: []
      }
      phase32_backup: {
        Row: {
          key: string
          kind: string
          saved_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          kind: string
          saved_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          kind?: string
          saved_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      phase35_function_backup: {
        Row: {
          acl: string | null
          def: string
          fn: string
          saved_at: string
          src_md5: string
        }
        ComputedFields: never
        Insert: {
          acl?: string | null
          def: string
          fn: string
          saved_at?: string
          src_md5: string
        }
        Update: {
          acl?: string | null
          def?: string
          fn?: string
          saved_at?: string
          src_md5?: string
        }
        Relationships: []
      }
      phase35_guard_log_backup: {
        Row: {
          applied_at: string | null
          fn: string | null
          kind: string | null
          new_md5: string | null
          old_md5: string | null
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          fn?: string | null
          kind?: string | null
          new_md5?: string | null
          old_md5?: string | null
        }
        Update: {
          applied_at?: string | null
          fn?: string | null
          kind?: string | null
          new_md5?: string | null
          old_md5?: string | null
        }
        Relationships: []
      }
      phase37_function_backup: {
        Row: {
          acl: string | null
          def: string
          fn: string
          saved_at: string
          src_md5: string
        }
        ComputedFields: never
        Insert: {
          acl?: string | null
          def: string
          fn: string
          saved_at?: string
          src_md5: string
        }
        Update: {
          acl?: string | null
          def?: string
          fn?: string
          saved_at?: string
          src_md5?: string
        }
        Relationships: []
      }
      phase37_guard_log_backup: {
        Row: {
          applied_at: string | null
          fn: string | null
          kind: string | null
          new_md5: string | null
          old_md5: string | null
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          fn?: string | null
          kind?: string | null
          new_md5?: string | null
          old_md5?: string | null
        }
        Update: {
          applied_at?: string | null
          fn?: string | null
          kind?: string | null
          new_md5?: string | null
          old_md5?: string | null
        }
        Relationships: []
      }
      plan_prices: {
        Row: {
          amount_pence: number
          billing_interval: string
          legacy: boolean
          lookup_key: string
          plan_key: string
          stripe_price_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_pence: number
          billing_interval: string
          legacy: boolean
          lookup_key: string
          plan_key: string
          stripe_price_id?: string | null
        }
        Update: {
          amount_pence?: number
          billing_interval?: string
          legacy?: boolean
          lookup_key?: string
          plan_key?: string
          stripe_price_id?: string | null
        }
        Relationships: []
      }
      platform_plan_prices: {
        Row: {
          created_at: string
          note: string | null
          plan_key: string
          stripe_price_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          note?: string | null
          plan_key: string
          stripe_price_id: string
        }
        Update: {
          created_at?: string
          note?: string | null
          plan_key?: string
          stripe_price_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_plan_prices_plan_key_fkey"
            columns: ["plan_key"]
            isOneToOne: false
            referencedRelation: "platform_plans"
            referencedColumns: ["key"]
          },
        ]
      }
      platform_plans: {
        Row: {
          admin_limit: number | null
          ai_credit_limit: number
          annual_price: number
          archived_at: string | null
          created_at: string
          currency: string
          description: string | null
          document_limit: number
          features: NonNullable<Json>
          id: string
          is_active: boolean
          is_featured: boolean
          key: string
          member_limit: number
          monthly_price: number
          name: string
          project_limit: number
          storage_limit_mb: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_limit?: number | null
          ai_credit_limit?: number
          annual_price?: number
          archived_at?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          document_limit?: number
          features?: NonNullable<Json>
          id?: string
          is_active?: boolean
          is_featured?: boolean
          key: string
          member_limit?: number
          monthly_price?: number
          name: string
          project_limit?: number
          storage_limit_mb?: number
          updated_at?: string
        }
        Update: {
          admin_limit?: number | null
          ai_credit_limit?: number
          annual_price?: number
          archived_at?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          document_limit?: number
          features?: NonNullable<Json>
          id?: string
          is_active?: boolean
          is_featured?: boolean
          key?: string
          member_limit?: number
          monthly_price?: number
          name?: string
          project_limit?: number
          storage_limit_mb?: number
          updated_at?: string
        }
        Relationships: []
      }
      platform_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      platform_tools: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          key: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          key: string
          name: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          key?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      post_comments: {
        Row: {
          content: string
          created_at: string
          id: string
          post_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          post_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          post_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      products_services: {
        Row: {
          category: string
          cost: number | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          price: number
          stock_quantity: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          cost?: number | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          price?: number
          stock_quantity?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          cost?: number | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          price?: number
          stock_quantity?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          company: string | null
          connection_count: number | null
          country_code: string | null
          created_at: string | null
          currency_code: string | null
          date_format: string | null
          display_name: string | null
          email: string | null
          experience_years: number | null
          full_name: string | null
          headline: string | null
          id: string
          industry: string | null
          is_active: boolean | null
          is_public: boolean | null
          is_trial_active: boolean | null
          language_code: string | null
          linkedin_url: string | null
          location: string | null
          position: string | null
          skills: string[] | null
          theme: string | null
          time_format: string | null
          timezone: string | null
          trial_ends_at: string | null
          trial_expired: boolean | null
          trial_started_at: string | null
          twitter_url: string | null
          updated_at: string | null
          website: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          company?: string | null
          connection_count?: number | null
          country_code?: string | null
          created_at?: string | null
          currency_code?: string | null
          date_format?: string | null
          display_name?: string | null
          email?: string | null
          experience_years?: number | null
          full_name?: string | null
          headline?: string | null
          id: string
          industry?: string | null
          is_active?: boolean | null
          is_public?: boolean | null
          is_trial_active?: boolean | null
          language_code?: string | null
          linkedin_url?: string | null
          location?: string | null
          position?: string | null
          skills?: string[] | null
          theme?: string | null
          time_format?: string | null
          timezone?: string | null
          trial_ends_at?: string | null
          trial_expired?: boolean | null
          trial_started_at?: string | null
          twitter_url?: string | null
          updated_at?: string | null
          website?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          company?: string | null
          connection_count?: number | null
          country_code?: string | null
          created_at?: string | null
          currency_code?: string | null
          date_format?: string | null
          display_name?: string | null
          email?: string | null
          experience_years?: number | null
          full_name?: string | null
          headline?: string | null
          id?: string
          industry?: string | null
          is_active?: boolean | null
          is_public?: boolean | null
          is_trial_active?: boolean | null
          language_code?: string | null
          linkedin_url?: string | null
          location?: string | null
          position?: string | null
          skills?: string[] | null
          theme?: string | null
          time_format?: string | null
          timezone?: string | null
          trial_ends_at?: string | null
          trial_expired?: boolean | null
          trial_started_at?: string | null
          twitter_url?: string | null
          updated_at?: string | null
          website?: string | null
        }
        Relationships: []
      }
      project_activities: {
        Row: {
          activity_type: string
          created_at: string
          description: string | null
          id: string
          metadata: Json | null
          project_id: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          created_at?: string
          description?: string | null
          id?: string
          metadata?: Json | null
          project_id: string
          title: string
          user_id: string
        }
        Update: {
          activity_type?: string
          created_at?: string
          description?: string | null
          id?: string
          metadata?: Json | null
          project_id?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_activities_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_members: {
        Row: {
          created_at: string | null
          id: string
          project_id: string
          role: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          project_id: string
          role?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          project_id?: string
          role?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_share_logs: {
        Row: {
          created_at: string
          id: string
          ip_address: unknown
          message: string | null
          project_id: string
          recipient_email: string | null
          recipient_user_id: string | null
          share_method: string
          shared_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ip_address?: unknown
          message?: string | null
          project_id: string
          recipient_email?: string | null
          recipient_user_id?: string | null
          share_method: string
          shared_by: string
        }
        Update: {
          created_at?: string
          id?: string
          ip_address?: unknown
          message?: string | null
          project_id?: string
          recipient_email?: string | null
          recipient_user_id?: string | null
          share_method?: string
          shared_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_share_logs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_time_entries: {
        Row: {
          company_id: string | null
          created_at: string
          description: string | null
          duration_minutes: number
          end_time: string | null
          hourly_rate: number | null
          hourly_rate_pence: number | null
          id: string
          is_billable: boolean
          paused_at: string | null
          paused_seconds: number
          project_id: string | null
          start_time: string
          task_name: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number
          end_time?: string | null
          hourly_rate?: number | null
          hourly_rate_pence?: number | null
          id?: string
          is_billable?: boolean
          paused_at?: string | null
          paused_seconds?: number
          project_id?: string | null
          start_time: string
          task_name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number
          end_time?: string | null
          hourly_rate?: number | null
          hourly_rate_pence?: number | null
          id?: string
          is_billable?: boolean
          paused_at?: string | null
          paused_seconds?: number
          project_id?: string | null
          start_time?: string
          task_name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_time_entries_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_time_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          actual_hours: number | null
          archived_at: string | null
          budget: number | null
          client: string | null
          color: string
          created_at: string
          custom_columns: Json | null
          custom_fields: Json | null
          deadline: string | null
          deleted_at: string | null
          description: string | null
          estimated_hours: number | null
          id: string
          members: Json | null
          name: string
          organization_id: string | null
          priority: string | null
          progress: number
          stage: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actual_hours?: number | null
          archived_at?: string | null
          budget?: number | null
          client?: string | null
          color?: string
          created_at?: string
          custom_columns?: Json | null
          custom_fields?: Json | null
          deadline?: string | null
          deleted_at?: string | null
          description?: string | null
          estimated_hours?: number | null
          id?: string
          members?: Json | null
          name: string
          organization_id?: string | null
          priority?: string | null
          progress?: number
          stage?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          actual_hours?: number | null
          archived_at?: string | null
          budget?: number | null
          client?: string | null
          color?: string
          created_at?: string
          custom_columns?: Json | null
          custom_fields?: Json | null
          deadline?: string | null
          deleted_at?: string | null
          description?: string | null
          estimated_hours?: number | null
          id?: string
          members?: Json | null
          name?: string
          organization_id?: string | null
          priority?: string | null
          progress?: number
          stage?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      public_help_ai_counters: {
        Row: {
          count: number
          day: string
          in_flight_until: string | null
          key_hash: string
          kind: string
          last_at: string | null
          model_input_units: number
          model_output_units: number
        }
        ComputedFields: never
        Insert: {
          count?: number
          day: string
          in_flight_until?: string | null
          key_hash: string
          kind: string
          last_at?: string | null
          model_input_units?: number
          model_output_units?: number
        }
        Update: {
          count?: number
          day?: string
          in_flight_until?: string | null
          key_hash?: string
          kind?: string
          last_at?: string | null
          model_input_units?: number
          model_output_units?: number
        }
        Relationships: []
      }
      public_lead_visitors: {
        Row: {
          lead_id: string
          linked_at: string
          visitor_hash: string
        }
        ComputedFields: never
        Insert: {
          lead_id: string
          linked_at?: string
          visitor_hash: string
        }
        Update: {
          lead_id?: string
          linked_at?: string
          visitor_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_lead_visitors_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "public_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      public_leads: {
        Row: {
          consent_at: string
          consent_language: string
          consent_source: string
          consent_text_version: string
          contacted_at: string | null
          email: string
          first_question: string | null
          first_seen_at: string
          id: string
          last_seen_at: string
          marketing_consent: boolean
          name: string
          status: string
          status_changed_at: string | null
          unsubscribe_token: string
          unsubscribed_at: string | null
        }
        ComputedFields: never
        Insert: {
          consent_at?: string
          consent_language: string
          consent_source: string
          consent_text_version: string
          contacted_at?: string | null
          email: string
          first_question?: string | null
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          marketing_consent?: boolean
          name: string
          status?: string
          status_changed_at?: string | null
          unsubscribe_token?: string
          unsubscribed_at?: string | null
        }
        Update: {
          consent_at?: string
          consent_language?: string
          consent_source?: string
          consent_text_version?: string
          contacted_at?: string | null
          email?: string
          first_question?: string | null
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          marketing_consent?: boolean
          name?: string
          status?: string
          status_changed_at?: string | null
          unsubscribe_token?: string
          unsubscribed_at?: string | null
        }
        Relationships: []
      }
      quotes: {
        Row: {
          archived_at: string | null
          client_address: string | null
          client_email: string | null
          client_name: string | null
          company_address: string | null
          company_name: string | null
          created_at: string
          currency: string | null
          id: string
          items: Json | null
          logo_url: string | null
          notes: string | null
          quote_number: string
          status: string | null
          subtotal: number | null
          tax_amount: number | null
          tax_rate: number | null
          total_amount: number | null
          updated_at: string
          user_id: string
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_address?: string | null
          client_email?: string | null
          client_name?: string | null
          company_address?: string | null
          company_name?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          items?: Json | null
          logo_url?: string | null
          notes?: string | null
          quote_number: string
          status?: string | null
          subtotal?: number | null
          tax_amount?: number | null
          tax_rate?: number | null
          total_amount?: number | null
          updated_at?: string
          user_id: string
          valid_until?: string | null
        }
        Update: {
          archived_at?: string | null
          client_address?: string | null
          client_email?: string | null
          client_name?: string | null
          company_address?: string | null
          company_name?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          items?: Json | null
          logo_url?: string | null
          notes?: string | null
          quote_number?: string
          status?: string | null
          subtotal?: number | null
          tax_amount?: number | null
          tax_rate?: number | null
          total_amount?: number | null
          updated_at?: string
          user_id?: string
          valid_until?: string | null
        }
        Relationships: []
      }
      rota_employees: {
        Row: {
          color: string | null
          contracted_hours: number | null
          created_at: string
          created_by: string | null
          email: string | null
          full_name: string
          id: string
          is_active: boolean
          job_title: string | null
          organization_id: string
          pay_rate_pence: number | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          contracted_hours?: number | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          full_name: string
          id?: string
          is_active?: boolean
          job_title?: string | null
          organization_id: string
          pay_rate_pence?: number | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          color?: string | null
          contracted_hours?: number | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          job_title?: string | null
          organization_id?: string
          pay_rate_pence?: number | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rota_employees_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rota_employees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rota_employees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rota_leave_allowances: {
        Row: {
          company_id: string
          created_at: string
          days: number
          employee_id: string
          id: string
          leave_year: number
          set_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          days: number
          employee_id: string
          id?: string
          leave_year: number
          set_by?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          days?: number
          employee_id?: string
          id?: string
          leave_year?: number
          set_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rota_leave_allowances_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rota_leave_allowances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "rota_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      rota_leave_requests: {
        Row: {
          cancelled_at: string | null
          cancelled_by: string | null
          change_requested: boolean
          company_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          employee_id: string
          end_date: string
          end_half: string
          id: string
          kind: string
          note: string | null
          requester_user_id: string | null
          start_date: string
          start_half: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          cancelled_by?: string | null
          change_requested?: boolean
          company_id: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          employee_id: string
          end_date: string
          end_half?: string
          id?: string
          kind?: string
          note?: string | null
          requester_user_id?: string | null
          start_date: string
          start_half?: string
          status?: string
          updated_at?: string
        }
        Update: {
          cancelled_at?: string | null
          cancelled_by?: string | null
          change_requested?: boolean
          company_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          employee_id?: string
          end_date?: string
          end_half?: string
          id?: string
          kind?: string
          note?: string | null
          requester_user_id?: string | null
          start_date?: string
          start_half?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rota_leave_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rota_leave_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "rota_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      rota_shifts: {
        Row: {
          break_minutes: number
          created_at: string
          created_by: string | null
          employee_id: string
          end_time: string
          id: string
          location: string | null
          notes: string | null
          organization_id: string
          role: string | null
          shift_date: string
          start_time: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          break_minutes?: number
          created_at?: string
          created_by?: string | null
          employee_id: string
          end_time: string
          id?: string
          location?: string | null
          notes?: string | null
          organization_id: string
          role?: string | null
          shift_date: string
          start_time: string
          status?: string
          updated_at?: string
        }
        Update: {
          break_minutes?: number
          created_at?: string
          created_by?: string | null
          employee_id?: string
          end_time?: string
          id?: string
          location?: string | null
          notes?: string | null
          organization_id?: string
          role?: string | null
          shift_date?: string
          start_time?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rota_shifts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "rota_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rota_shifts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      rota_week_publications: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          published_at: string
          published_by: string | null
          updated_at: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          published_at?: string
          published_by?: string | null
          updated_at?: string
          week_start: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          published_at?: string
          published_by?: string | null
          updated_at?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "rota_week_publications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      security_audit_logs: {
        Row: {
          action: string
          created_at: string
          id: string
          ip_address: unknown
          table_name: string
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          ip_address?: unknown
          table_name: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          ip_address?: unknown
          table_name?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      security_settings: {
        Row: {
          admin_requires_aal2: boolean
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_requires_aal2?: boolean
          id?: boolean
          updated_at?: string
        }
        Update: {
          admin_requires_aal2?: boolean
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      social_posts: {
        Row: {
          comment_count: number | null
          company_id: string | null
          content: string
          created_at: string
          id: string
          image_url: string | null
          is_public: boolean | null
          like_count: number | null
          media_urls: string[] | null
          post_type: string | null
          share_count: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_count?: number | null
          company_id?: string | null
          content: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_public?: boolean | null
          like_count?: number | null
          media_urls?: string[] | null
          post_type?: string | null
          share_count?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          comment_count?: number | null
          company_id?: string | null
          content?: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_public?: boolean | null
          like_count?: number | null
          media_urls?: string[] | null
          post_type?: string | null
          share_count?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_posts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      staking_reward_pools: {
        Row: {
          created_at: string
          description: string | null
          emission_per_second: number
          emitted_amount: number
          end_date: string
          id: string
          is_active: boolean
          name: string
          reward_token: string
          start_date: string
          total_budget: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          emission_per_second: number
          emitted_amount?: number
          end_date: string
          id?: string
          is_active?: boolean
          name: string
          reward_token?: string
          start_date?: string
          total_budget: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          emission_per_second?: number
          emitted_amount?: number
          end_date?: string
          id?: string
          is_active?: boolean
          name?: string
          reward_token?: string
          start_date?: string
          total_budget?: number
          updated_at?: string
        }
        Relationships: []
      }
      staking_rewards: {
        Row: {
          amount: number
          claimed: boolean
          claimed_at: string | null
          created_at: string
          description: string | null
          earned_at: string
          id: string
          reward_type: string
          stake_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          claimed?: boolean
          claimed_at?: string | null
          created_at?: string
          description?: string | null
          earned_at?: string
          id?: string
          reward_type: string
          stake_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          claimed?: boolean
          claimed_at?: string | null
          created_at?: string
          description?: string | null
          earned_at?: string
          id?: string
          reward_type?: string
          stake_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staking_rewards_stake_id_fkey"
            columns: ["stake_id"]
            isOneToOne: false
            referencedRelation: "user_stakes"
            referencedColumns: ["id"]
          },
        ]
      }
      staking_tiers: {
        Row: {
          apy_percentage: number
          badge_color: string
          created_at: string
          id: string
          is_active: boolean
          min_stake_amount: number
          monthly_credits: number
          name: string
          perks: NonNullable<Json>
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          apy_percentage?: number
          badge_color?: string
          created_at?: string
          id?: string
          is_active?: boolean
          min_stake_amount: number
          monthly_credits?: number
          name: string
          perks?: NonNullable<Json>
          sort_order?: number
          updated_at?: string
        }
        Update: {
          apy_percentage?: number
          badge_color?: string
          created_at?: string
          id?: string
          is_active?: boolean
          min_stake_amount?: number
          monthly_credits?: number
          name?: string
          perks?: NonNullable<Json>
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      staking_transactions: {
        Row: {
          amount: number
          block_number: number | null
          chain_id: number | null
          confirmed_at: string | null
          created_at: string
          error_message: string | null
          id: string
          stake_id: string | null
          status: string
          submitted_at: string | null
          tx_hash: string | null
          tx_type: string
          updated_at: string
          user_id: string
          wallet_address: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          block_number?: number | null
          chain_id?: number | null
          confirmed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          stake_id?: string | null
          status?: string
          submitted_at?: string | null
          tx_hash?: string | null
          tx_type: string
          updated_at?: string
          user_id: string
          wallet_address?: string | null
        }
        Update: {
          amount?: number
          block_number?: number | null
          chain_id?: number | null
          confirmed_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          stake_id?: string | null
          status?: string
          submitted_at?: string | null
          tx_hash?: string | null
          tx_type?: string
          updated_at?: string
          user_id?: string
          wallet_address?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "staking_transactions_stake_id_fkey"
            columns: ["stake_id"]
            isOneToOne: false
            referencedRelation: "user_stakes"
            referencedColumns: ["id"]
          },
        ]
      }
      staking_wallet_links: {
        Row: {
          chain_id: number
          created_at: string
          id: string
          is_active: boolean
          signature: string
          signed_message: string
          updated_at: string
          user_id: string
          verified_at: string
          wallet_address: string
        }
        ComputedFields: never
        Insert: {
          chain_id?: number
          created_at?: string
          id?: string
          is_active?: boolean
          signature: string
          signed_message: string
          updated_at?: string
          user_id: string
          verified_at?: string
          wallet_address: string
        }
        Update: {
          chain_id?: number
          created_at?: string
          id?: string
          is_active?: boolean
          signature?: string
          signed_message?: string
          updated_at?: string
          user_id?: string
          verified_at?: string
          wallet_address?: string
        }
        Relationships: []
      }
      stripe_webhook_events: {
        Row: {
          attempts: number
          claim_token: string | null
          completed_at: string | null
          event_id: string
          event_type: string
          id: string
          last_error: string | null
          locked_until: string | null
          processed_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claim_token?: string | null
          completed_at?: string | null
          event_id: string
          event_type: string
          id?: string
          last_error?: string | null
          locked_until?: string | null
          processed_at?: string
          status?: string
        }
        Update: {
          attempts?: number
          claim_token?: string | null
          completed_at?: string | null
          event_id?: string
          event_type?: string
          id?: string
          last_error?: string | null
          locked_until?: string | null
          processed_at?: string
          status?: string
        }
        Relationships: []
      }
      subscribers: {
        Row: {
          ai_credits_limit: number | null
          ai_credits_remaining: number | null
          ai_credits_reset_date: string | null
          billing_interval: string | null
          cancel_at_period_end: boolean
          canceled_at: string | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          email: string
          id: string
          payment_status: string | null
          plan_key: string | null
          stripe_customer_id: string | null
          stripe_price_id: string | null
          stripe_state_at: number | null
          stripe_subscription_id: string | null
          subscribed: boolean
          subscription_end: string | null
          subscription_status: string | null
          subscription_tier: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_credits_limit?: number | null
          ai_credits_remaining?: number | null
          ai_credits_reset_date?: string | null
          billing_interval?: string | null
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          email: string
          id?: string
          payment_status?: string | null
          plan_key?: string | null
          stripe_customer_id?: string | null
          stripe_price_id?: string | null
          stripe_state_at?: number | null
          stripe_subscription_id?: string | null
          subscribed?: boolean
          subscription_end?: string | null
          subscription_status?: string | null
          subscription_tier?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          ai_credits_limit?: number | null
          ai_credits_remaining?: number | null
          ai_credits_reset_date?: string | null
          billing_interval?: string | null
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          email?: string
          id?: string
          payment_status?: string | null
          plan_key?: string | null
          stripe_customer_id?: string | null
          stripe_price_id?: string | null
          stripe_state_at?: number | null
          stripe_subscription_id?: string | null
          subscribed?: boolean
          subscription_end?: string | null
          subscription_status?: string | null
          subscription_tier?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      suppliers: {
        Row: {
          address: string | null
          contact_person: string | null
          created_at: string
          email: string | null
          id: string
          is_active: boolean | null
          name: string
          payment_terms: string | null
          phone: string | null
          updated_at: string
          user_id: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          payment_terms?: string | null
          phone?: string | null
          updated_at?: string
          user_id: string
          website?: string | null
        }
        Update: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          payment_terms?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
          website?: string | null
        }
        Relationships: []
      }
      support_agents: {
        Row: {
          added_by: string
          created_at: string
          organization_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_by: string
          created_at?: string
          organization_id: string
          user_id: string
        }
        Update: {
          added_by?: string
          created_at?: string
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_agents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      support_attachments: {
        Row: {
          created_at: string
          file_name: string
          id: string
          is_internal: boolean
          message_id: string | null
          mime_type: string
          organization_id: string
          size_bytes: number
          storage_path: string
          ticket_id: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          is_internal?: boolean
          message_id?: string | null
          mime_type: string
          organization_id: string
          size_bytes: number
          storage_path: string
          ticket_id: string
          uploaded_by: string
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          is_internal?: boolean
          message_id?: string | null
          mime_type?: string
          organization_id?: string
          size_bytes?: number
          storage_path?: string
          ticket_id?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_attachments_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "support_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_attachments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_categories: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          name: string
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          name: string
          organization_id: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_categories_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      support_customers: {
        Row: {
          claimed_at: string | null
          client_name: string | null
          created_at: string
          display_name: string | null
          email: string
          expires_at: string
          id: string
          invited_by: string
          organization_id: string
          revoked_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          client_name?: string | null
          created_at?: string
          display_name?: string | null
          email: string
          expires_at?: string
          id?: string
          invited_by: string
          organization_id: string
          revoked_at?: string | null
          user_id?: string | null
        }
        Update: {
          claimed_at?: string | null
          client_name?: string | null
          created_at?: string
          display_name?: string | null
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          organization_id?: string
          revoked_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_customers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      support_email_outbox: {
        Row: {
          accepted_at: string | null
          attempts: number
          created_at: string
          dedupe_key: string
          id: string
          kind: string
          last_error: string | null
          locked_until: string | null
          message_id: string | null
          next_attempt_at: string
          organization_id: string
          provider_reply: string | null
          recipient_user_id: string
          status: string
          ticket_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          attempts?: number
          created_at?: string
          dedupe_key: string
          id?: string
          kind: string
          last_error?: string | null
          locked_until?: string | null
          message_id?: string | null
          next_attempt_at?: string
          organization_id: string
          provider_reply?: string | null
          recipient_user_id: string
          status?: string
          ticket_id: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          attempts?: number
          created_at?: string
          dedupe_key?: string
          id?: string
          kind?: string
          last_error?: string | null
          locked_until?: string | null
          message_id?: string | null
          next_attempt_at?: string
          organization_id?: string
          provider_reply?: string | null
          recipient_user_id?: string
          status?: string
          ticket_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_email_outbox_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "support_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_email_outbox_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_messages: {
        Row: {
          author_id: string
          body: string
          client_request_id: string
          created_at: string
          id: string
          is_internal: boolean
          organization_id: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          client_request_id: string
          created_at?: string
          id?: string
          is_internal?: boolean
          organization_id: string
          ticket_id: string
        }
        Update: {
          author_id?: string
          body?: string
          client_request_id?: string
          created_at?: string
          id?: string
          is_internal?: boolean
          organization_id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_notification_prefs: {
        Row: {
          email_enabled: boolean
          organization_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          email_enabled?: boolean
          organization_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          email_enabled?: boolean
          organization_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_notification_prefs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      support_settings: {
        Row: {
          created_at: string
          feedback_enabled: boolean
          logo_url: string | null
          next_ticket_number: number
          organization_id: string
          portal_enabled: boolean
          support_hours: string | null
          support_name: string
          time_zone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feedback_enabled?: boolean
          logo_url?: string | null
          next_ticket_number?: number
          organization_id: string
          portal_enabled?: boolean
          support_hours?: string | null
          support_name: string
          time_zone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          feedback_enabled?: boolean
          logo_url?: string | null
          next_ticket_number?: number
          organization_id?: string
          portal_enabled?: boolean
          support_hours?: string | null
          support_name?: string
          time_zone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      support_ticket_feedback: {
        Row: {
          comment: string | null
          created_at: string
          organization_id: string
          rating: number
          submitted_by: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          organization_id: string
          rating: number
          submitted_by: string
          ticket_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          organization_id?: string
          rating?: number
          submitted_by?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_feedback_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_ticket_feedback_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: true
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assignee_id: string | null
          category_id: string | null
          client_request_id: string
          closed_at: string | null
          created_at: string
          description: string
          id: string
          organization_id: string
          priority: string
          reference: string
          requester_id: string
          resolved_at: string | null
          status: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          category_id?: string | null
          client_request_id: string
          closed_at?: string | null
          created_at?: string
          description: string
          id?: string
          organization_id: string
          priority?: string
          reference: string
          requester_id: string
          resolved_at?: string | null
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          category_id?: string | null
          client_request_id?: string
          closed_at?: string | null
          created_at?: string
          description?: string
          id?: string
          organization_id?: string
          priority?: string
          reference?: string
          requester_id?: string
          resolved_at?: string | null
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "support_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          created_at: string | null
          id: string
          role: string | null
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          role?: string | null
          team_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: string | null
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          created_at: string | null
          created_by: string | null
          id: string
          name: string
          organization_id: string | null
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          name: string
          organization_id?: string | null
          owner_id: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          name?: string
          organization_id?: string | null
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teams_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      template_applications: {
        Row: {
          created_at: string
          created_by: string
          id: string
          idempotency_key: string
          kind: string | null
          organization_id: string
          primary_project_id: string | null
          status: string
          template_slug: string | null
          updated_at: string
          workspace_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          idempotency_key: string
          kind?: string | null
          organization_id: string
          primary_project_id?: string | null
          status?: string
          template_slug?: string | null
          updated_at?: string
          workspace_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          idempotency_key?: string
          kind?: string | null
          organization_id?: string
          primary_project_id?: string | null
          status?: string
          template_slug?: string | null
          updated_at?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "template_applications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      template_catalog: {
        Row: {
          created_at: string
          created_by: string | null
          data: NonNullable<Json>
          id: string
          is_custom: boolean
          slug: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          data?: NonNullable<Json>
          id?: string
          is_custom?: boolean
          slug: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data?: NonNullable<Json>
          id?: string
          is_custom?: boolean
          slug?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      template_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          metadata: NonNullable<Json>
          template_slug: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          template_slug: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          template_slug?: string
          user_id?: string | null
        }
        Relationships: []
      }
      time_tracker_settings: {
        Row: {
          default_billable: boolean
          default_rate_pence: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          default_billable?: boolean
          default_rate_pence?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          default_billable?: boolean
          default_rate_pence?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      todo_comments: {
        Row: {
          content: string
          created_at: string
          id: string
          todo_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          todo_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          todo_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "todo_comments_todo_id_fkey"
            columns: ["todo_id"]
            isOneToOne: false
            referencedRelation: "todos"
            referencedColumns: ["id"]
          },
        ]
      }
      todo_history: {
        Row: {
          created_at: string
          field_name: string
          id: string
          new_value: string | null
          old_value: string | null
          todo_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          field_name: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          todo_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          field_name?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          todo_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "todo_history_todo_id_fkey"
            columns: ["todo_id"]
            isOneToOne: false
            referencedRelation: "todos"
            referencedColumns: ["id"]
          },
        ]
      }
      todo_subtasks: {
        Row: {
          completed: boolean
          created_at: string
          id: string
          title: string
          todo_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          created_at?: string
          id?: string
          title: string
          todo_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed?: boolean
          created_at?: string
          id?: string
          title?: string
          todo_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "todo_subtasks_todo_id_fkey"
            columns: ["todo_id"]
            isOneToOne: false
            referencedRelation: "todos"
            referencedColumns: ["id"]
          },
        ]
      }
      todos: {
        Row: {
          actual_hours: number | null
          archived_at: string | null
          assigned_to: string | null
          completed_at: string | null
          created_at: string
          description: string | null
          due_date: string | null
          estimated_hours: number | null
          id: string
          labels: string[] | null
          organization_id: string | null
          parent_id: string | null
          priority: string
          project_id: string | null
          reporter_id: string | null
          start_date: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actual_hours?: number | null
          archived_at?: string | null
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          estimated_hours?: number | null
          id?: string
          labels?: string[] | null
          organization_id?: string | null
          parent_id?: string | null
          priority?: string
          project_id?: string | null
          reporter_id?: string | null
          start_date?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          actual_hours?: number | null
          archived_at?: string | null
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          estimated_hours?: number | null
          id?: string
          labels?: string[] | null
          organization_id?: string | null
          parent_id?: string | null
          priority?: string
          project_id?: string | null
          reporter_id?: string | null
          start_date?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "todos_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "todos_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "todos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "todos_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      trial_email_log: {
        Row: {
          id: string
          kind: string
          outbox_id: string | null
          queued_at: string
          trial_ends_at: string
          unsubscribe_token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind: string
          outbox_id?: string | null
          queued_at?: string
          trial_ends_at: string
          unsubscribe_token?: string
          user_id: string
        }
        Update: {
          id?: string
          kind?: string
          outbox_id?: string | null
          queued_at?: string
          trial_ends_at?: string
          unsubscribe_token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trial_email_log_outbox_id_fkey"
            columns: ["outbox_id"]
            isOneToOne: false
            referencedRelation: "trial_email_outbox"
            referencedColumns: ["id"]
          },
        ]
      }
      trial_email_outbox: {
        Row: {
          accepted_at: string | null
          attempts: number
          created_at: string
          id: string
          kind: string
          last_error: string | null
          locked_until: string | null
          next_attempt_at: string
          provider_reply: string | null
          status: string
          trial_ends_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          attempts?: number
          created_at?: string
          id?: string
          kind: string
          last_error?: string | null
          locked_until?: string | null
          next_attempt_at?: string
          provider_reply?: string | null
          status?: string
          trial_ends_at: string
          updated_at?: string
          user_id: string
        }
        Update: {
          accepted_at?: string | null
          attempts?: number
          created_at?: string
          id?: string
          kind?: string
          last_error?: string | null
          locked_until?: string | null
          next_attempt_at?: string
          provider_reply?: string | null
          status?: string
          trial_ends_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      trial_email_settings: {
        Row: {
          catchup_max_days: number
          daily_cap: number
          enabled: boolean
          followup_after_hours: number
          followup_gap_hours: number
          id: boolean
          reminder_from_hours: number
          reminder_to_hours: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          catchup_max_days?: number
          daily_cap?: number
          enabled?: boolean
          followup_after_hours?: number
          followup_gap_hours?: number
          id?: boolean
          reminder_from_hours?: number
          reminder_to_hours?: number
          updated_at?: string
        }
        Update: {
          catchup_max_days?: number
          daily_cap?: number
          enabled?: boolean
          followup_after_hours?: number
          followup_gap_hours?: number
          id?: boolean
          reminder_from_hours?: number
          reminder_to_hours?: number
          updated_at?: string
        }
        Relationships: []
      }
      user_2fa_attempts: {
        Row: {
          attempt_count: number | null
          blocked_until: string | null
          created_at: string | null
          email: string | null
          id: string
          last_attempt_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number | null
          blocked_until?: string | null
          created_at?: string | null
          email?: string | null
          id?: string
          last_attempt_at?: string | null
          user_id?: string | null
        }
        Update: {
          attempt_count?: number | null
          blocked_until?: string | null
          created_at?: string | null
          email?: string | null
          id?: string
          last_attempt_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      user_2fa_codes: {
        Row: {
          code: string
          code_type: string
          created_at: string
          expires_at: string
          id: string
          used: boolean
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          code_type: string
          created_at?: string
          expires_at?: string
          id?: string
          used?: boolean
          user_id?: string | null
        }
        Update: {
          code?: string
          code_type?: string
          created_at?: string
          expires_at?: string
          id?: string
          used?: boolean
          user_id?: string | null
        }
        Relationships: []
      }
      user_2fa_settings: {
        Row: {
          backup_codes: string[] | null
          created_at: string
          email_verified: boolean
          id: string
          is_enabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          backup_codes?: string[] | null
          created_at?: string
          email_verified?: boolean
          id?: string
          is_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          backup_codes?: string[] | null
          created_at?: string
          email_verified?: boolean
          id?: string
          is_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_ai_preferences: {
        Row: {
          business_stage: string | null
          created_at: string
          id: string
          industry: string | null
          interaction_history: Json | null
          preferred_ai_features: string[] | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_stage?: string | null
          created_at?: string
          id?: string
          industry?: string | null
          interaction_history?: Json | null
          preferred_ai_features?: string[] | null
          updated_at?: string
          user_id: string
        }
        Update: {
          business_stage?: string | null
          created_at?: string
          id?: string
          industry?: string | null
          interaction_history?: Json | null
          preferred_ai_features?: string[] | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_document_templates: {
        Row: {
          accent_color: string | null
          created_at: string
          invoice_template: string
          quote_template: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string | null
          created_at?: string
          invoice_template?: string
          quote_template?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          accent_color?: string | null
          created_at?: string
          invoice_template?: string
          quote_template?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_documents: {
        Row: {
          document_id: string
          download_count: number
          id: string
          last_downloaded_at: string | null
          purchased_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          document_id: string
          download_count?: number
          id?: string
          last_downloaded_at?: string | null
          purchased_at?: string
          user_id: string
        }
        Update: {
          document_id?: string
          download_count?: number
          id?: string
          last_downloaded_at?: string | null
          purchased_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_documents_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      user_favorite_tools: {
        Row: {
          created_at: string
          id: string
          tool_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          tool_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          tool_id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_favorites: {
        Row: {
          created_at: string
          document_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          document_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_favorites_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      user_integrations: {
        Row: {
          access_token: string | null
          connected_at: string | null
          created_at: string | null
          expires_at: string | null
          id: string
          integration_name: string
          is_connected: boolean | null
          metadata: Json | null
          refresh_token: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          connected_at?: string | null
          created_at?: string | null
          expires_at?: string | null
          id?: string
          integration_name: string
          is_connected?: boolean | null
          metadata?: Json | null
          refresh_token?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          access_token?: string | null
          connected_at?: string | null
          created_at?: string | null
          expires_at?: string | null
          id?: string
          integration_name?: string
          is_connected?: boolean | null
          metadata?: Json | null
          refresh_token?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_notification_preferences: {
        Row: {
          created_at: string
          due_reminder_hours: number
          email_project_update: boolean
          email_task_assigned: boolean
          email_task_comment: boolean
          email_task_completed: boolean
          email_task_due_reminder: boolean
          email_task_overdue: boolean
          email_task_status_changed: boolean
          email_weekly_digest: boolean
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          due_reminder_hours?: number
          email_project_update?: boolean
          email_task_assigned?: boolean
          email_task_comment?: boolean
          email_task_completed?: boolean
          email_task_due_reminder?: boolean
          email_task_overdue?: boolean
          email_task_status_changed?: boolean
          email_weekly_digest?: boolean
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          due_reminder_hours?: number
          email_project_update?: boolean
          email_task_assigned?: boolean
          email_task_comment?: boolean
          email_task_completed?: boolean
          email_task_due_reminder?: boolean
          email_task_overdue?: boolean
          email_task_status_changed?: boolean
          email_weekly_digest?: boolean
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_stakes: {
        Row: {
          accrued_rewards: number
          amount: number
          apy_percentage: number
          created_at: string
          id: string
          last_claim_at: string | null
          lock_period_days: number
          staked_at: string
          status: string
          transaction_hash: string | null
          unlocks_at: string
          unstaked_at: string | null
          updated_at: string
          user_id: string
          wallet_address: string | null
          wallet_link_id: string | null
        }
        ComputedFields: never
        Insert: {
          accrued_rewards?: number
          amount: number
          apy_percentage?: number
          created_at?: string
          id?: string
          last_claim_at?: string | null
          lock_period_days?: number
          staked_at?: string
          status?: string
          transaction_hash?: string | null
          unlocks_at: string
          unstaked_at?: string | null
          updated_at?: string
          user_id: string
          wallet_address?: string | null
          wallet_link_id?: string | null
        }
        Update: {
          accrued_rewards?: number
          amount?: number
          apy_percentage?: number
          created_at?: string
          id?: string
          last_claim_at?: string | null
          lock_period_days?: number
          staked_at?: string
          status?: string
          transaction_hash?: string | null
          unlocks_at?: string
          unstaked_at?: string | null
          updated_at?: string
          user_id?: string
          wallet_address?: string | null
          wallet_link_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_stakes_wallet_link_id_fkey"
            columns: ["wallet_link_id"]
            isOneToOne: false
            referencedRelation: "staking_wallet_links"
            referencedColumns: ["id"]
          },
        ]
      }
      wave1_backfill_journal: {
        Row: {
          applied_at: string
          id: number
          method: string
          new_org_id: string
          old_org_id: string | null
          row_id: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string
          id?: number
          method: string
          new_org_id: string
          old_org_id?: string | null
          row_id: string
          table_name: string
        }
        Update: {
          applied_at?: string
          id?: number
          method?: string
          new_org_id?: string
          old_org_id?: string | null
          row_id?: string
          table_name?: string
        }
        Relationships: []
      }
      wave1_created_objects: {
        Row: {
          created_at: string
          object_kind: string
          object_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          object_kind: string
          object_name: string
        }
        Update: {
          created_at?: string
          object_kind?: string
          object_name?: string
        }
        Relationships: []
      }
      wave1_unresolved_rows: {
        Row: {
          class: string
          detected_at: string
          id: number
          owner_user: string | null
          parent_id: string | null
          reason: string
          row_id: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          class: string
          detected_at?: string
          id?: number
          owner_user?: string | null
          parent_id?: string | null
          reason: string
          row_id: string
          table_name: string
        }
        Update: {
          class?: string
          detected_at?: string
          id?: number
          owner_user?: string | null
          parent_id?: string | null
          reason?: string
          row_id?: string
          table_name?: string
        }
        Relationships: []
      }
      workflow_run_logs: {
        Row: {
          created_at: string
          id: string
          provider: string
          request_summary: NonNullable<Json>
          response_summary: NonNullable<Json>
          run_id: string | null
          status: string
          step: string
          step_index: number | null
          user_id: string
          workflow_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          provider: string
          request_summary?: NonNullable<Json>
          response_summary?: NonNullable<Json>
          run_id?: string | null
          status: string
          step: string
          step_index?: number | null
          user_id: string
          workflow_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          provider?: string
          request_summary?: NonNullable<Json>
          response_summary?: NonNullable<Json>
          run_id?: string | null
          status?: string
          step?: string
          step_index?: number | null
          user_id?: string
          workflow_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      ai_spend_monthly: {
        Row: {
          calls: number | null
          feature: string | null
          month: string | null
          unpriced_calls: number | null
          usd_micros: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          connection_count: number | null
          created_at: string | null
          display_name: string | null
          experience_years: number | null
          headline: string | null
          id: string | null
          industry: string | null
          skills: string[] | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          connection_count?: number | null
          created_at?: string | null
          display_name?: string | null
          experience_years?: number | null
          headline?: string | null
          id?: string | null
          industry?: string | null
          skills?: string[] | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          connection_count?: number | null
          created_at?: string | null
          display_name?: string | null
          experience_years?: number | null
          headline?: string | null
          id?: string | null
          industry?: string | null
          skills?: string[] | null
        }
        Relationships: []
      }
    }
    Functions: {
      _access_entitled: {
        Args: { _status: string; _subscribed: boolean }
        Returns: boolean
      }
      _access_state_for: {
        Args: { _uid: string }
        Returns: {
          days_left: number
          owner_name: string
          plan_key: string
          state: string
          subscription_status: string
          trial_ends_at: string
          via: string
        }[]
      }
      _admin_seat_needs_new: {
        Args: { _email: string; _org: string; _user: string }
        Returns: boolean
      }
      _ai_spend_month: { Args: { p_month: string }; Returns: Json }
      _ai_topup_balance: {
        Args: { p_user_id: string }
        Returns: {
          credits: number
          next_expiry: string
        }[]
      }
      _data_rights_close_org: {
        Args: { p_actor: string; p_company: string }
        Returns: number
      }
      _data_rights_company_tables: {
        Args: Record<PropertyKey, never>
        Returns: {
          col: string
          tbl: unknown
        }[]
      }
      _data_rights_gate_is_open: { Args: { p_kind: string }; Returns: boolean }
      _data_rights_gate_set: {
        Args: { p_kind: string; p_open: boolean }
        Returns: undefined
      }
      _leave_slot_from: { Args: { d: string; half: string }; Returns: number }
      _leave_slot_to: { Args: { d: string; half: string }; Returns: number }
      _leave_working_days: {
        Args: {
          p_end: string
          p_end_half: string
          p_from: string
          p_start: string
          p_start_half: string
          p_to: string
        }
        Returns: number
      }
      _ledger_auto_apply: {
        Args: { p_invoice: string; p_org: string }
        Returns: number
      }
      _ledger_auto_apply_record: {
        Args: { p_id: string; p_org: string; p_table: string }
        Returns: number
      }
      _ledger_auto_bill_plan: {
        Args: { p_bill: string; p_org: string }
        Returns: Json
      }
      _ledger_auto_category_account: {
        Args: { p_category: string; p_org: string }
        Returns: Json
      }
      _ledger_auto_category_key: {
        Args: { p_category: string }
        Returns: string
      }
      _ledger_auto_default_categories: {
        Args: Record<PropertyKey, never>
        Returns: {
          category_key: string
          code: string
          system_key: string
        }[]
      }
      _ledger_auto_expense_plan: {
        Args: { p_expense: string; p_org: string }
        Returns: Json
      }
      _ledger_auto_flag: {
        Args: {
          p_id: string
          p_kind: string
          p_label: string
          p_org: string
          p_reason: string
          p_table: string
        }
        Returns: undefined
      }
      _ledger_auto_issue: {
        Args: {
          p_invoice: string
          p_kind: string
          p_label: string
          p_org: string
          p_reason: string
        }
        Returns: undefined
      }
      _ledger_auto_journal: {
        Args: {
          p_date: string
          p_lines: Json
          p_memo: string
          p_org: string
          p_poster: string
          p_reverses?: string
          p_source_id: string
          p_source_type: string
        }
        Returns: string
      }
      _ledger_auto_org_ready: { Args: { p_org: string }; Returns: boolean }
      _ledger_auto_pence: { Args: { v: number }; Returns: number }
      _ledger_auto_plan: {
        Args: { p_invoice: string; p_org: string }
        Returns: Json
      }
      _ledger_auto_preview_records: { Args: { p_org: string }; Returns: Json }
      _ledger_auto_record_plan: {
        Args: { p_id: string; p_org: string; p_table: string }
        Returns: Json
      }
      _ledger_auto_seed_category_map: {
        Args: { p_org: string }
        Returns: number
      }
      _ledger_auto_source_ready: {
        Args: { p_org: string; p_table: string }
        Returns: boolean
      }
      _ledger_auto_vat_registered: {
        Args: { p_date: string; p_org: string }
        Returns: boolean
      }
      _ledger_auto_want: {
        Args: {
          p_date: string
          p_hash: string
          p_lines: Json
          p_memo: string
          p_reason: string
          p_requires?: string
          p_source_type: string
          p_total: number
        }
        Returns: Json
      }
      _ledger_bank_allowed_account: {
        Args: {
          p_account: string
          p_bank_ledger_account: string
          p_org: string
        }
        Returns: boolean
      }
      _ledger_bank_audit: {
        Args: {
          p_action: string
          p_details: Json
          p_id: string
          p_resource: string
        }
        Returns: undefined
      }
      _ledger_bank_match_run: {
        Args: { p_bank_account: string; p_org: string }
        Returns: Json
      }
      _ledger_bank_open_payments: {
        Args: { p_account: string; p_org: string }
        Returns: {
          bank_pence: number
          entry_date: string
          kind: string
          posting_id: string
          source_label: string
        }[]
      }
      _ledger_bank_post_line: {
        Args: {
          p_account: string
          p_key: string
          p_line: string
          p_org: string
        }
        Returns: Json
      }
      _ledger_bank_posting_pence: {
        Args: { p_account: string; p_entry: string }
        Returns: number
      }
      _ledger_bank_try_date: { Args: { p: string }; Returns: string }
      _ledger_org_open: { Args: { p_org: string }; Returns: boolean }
      _ledger_post: {
        Args: {
          p_entry_date: string
          p_idempotency_key: string
          p_lines: Json
          p_memo: string
          p_org: string
          p_reason: string
          p_reverses?: string
          p_source_type: string
        }
        Returns: Json
      }
      _ledger_require_writer: { Args: { p_org: string }; Returns: undefined }
      _ledger_rule: { Args: { p_org: string; p_user: string }; Returns: string }
      _ledger_ye_date: {
        Args: { p_day: number; p_month: number; p_year: number }
        Returns: string
      }
      _ledger_ye_first: {
        Args: { p_day: number; p_month: number; p_start: string }
        Returns: string
      }
      _ledger_ye_lines: {
        Args: { p_org: string; p_year_end: string }
        Returns: {
          account_id: string
          code: string
          is_active: boolean
          name: string
          net: number
          type: string
        }[]
      }
      _ledger_ye_next: {
        Args: {
          p_day: number
          p_locked: string
          p_month: number
          p_start: string
        }
        Returns: string
      }
      _ledger_ye_warnings: {
        Args: { p_from: string; p_org: string; p_to: string }
        Returns: Json
      }
      _mask_email: { Args: { p: string }; Returns: string }
      _notification_money: {
        Args: { _amount: number; _currency: string }
        Returns: string
      }
      _notification_today: { Args: { _user: string }; Returns: string }
      _notification_wanted: {
        Args: { _type: string; _user: string }
        Returns: boolean
      }
      _notify: {
        Args: {
          _dedupe: string
          _link: string
          _message: string
          _title: string
          _type: string
          _user: string
        }
        Returns: boolean
      }
      _org_billing_owner: { Args: { _org: string }; Returns: string }
      _seat_caps_enabled: { Args: Record<PropertyKey, never>; Returns: boolean }
      _seat_needs_new: {
        Args: { _email: string; _org: string; _user: string }
        Returns: boolean
      }
      _seat_plan: {
        Args: { _bo: string }
        Returns: {
          admin_limit: number
          member_limit: number
          plan_key: string
        }[]
      }
      _seat_pool: {
        Args: { _org: string }
        Returns: {
          basis: string
          billing_owner: string
          enforced: boolean
          pending: number
          pooled_companies: number
          seat_limit: number
          used: number
        }[]
      }
      _seat_pool_admins: {
        Args: { _org: string }
        Returns: {
          admin_limit: number
          admin_pending: number
          admin_used: number
          enforced: boolean
        }[]
      }
      _seat_pool_lock: { Args: { _org: string }; Returns: undefined }
      _seat_pool_orgs: { Args: { _org: string }; Returns: string[] }
      _subscriber_monthly_value: {
        Args: {
          _interval: string
          _plan_key: string
          _price_id: string
          _status: string
          _subscribed: boolean
          _tier: string
        }
        Returns: {
          basis: string
          monthly: number
        }[]
      }
      _support_notify_staff: {
        Args: { _assignee: string; _msg: string; _org: string; _title: string }
        Returns: undefined
      }
      _suspension_protected: { Args: { _uid: string }; Returns: boolean }
      _trial_email_candidates: {
        Args: Record<PropertyKey, never>
        Returns: {
          kind: string
          skip_reason: string
          trial_ends_at: string
          user_id: string
        }[]
      }
      _trial_email_skip_reason: {
        Args: { _kind: string; _uid: string }
        Returns: string
      }
      add_project_member: {
        Args: { p_project_id: string; p_role?: string; p_user_id: string }
        Returns: Json
      }
      add_team_member: {
        Args: { p_role?: string; p_team_id: string; p_user_id: string }
        Returns: Json
      }
      admin_ai_ledger_summary: { Args: { _days?: number }; Returns: Json }
      admin_ai_spend_month: { Args: { p_month?: string }; Returns: Json }
      admin_ai_spend_settings: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_ai_stats: { Args: { _days?: number }; Returns: Json }
      admin_ai_topup_summary: { Args: { _days?: number }; Returns: Json }
      admin_analytics_series: { Args: { _days?: number }; Returns: Json }
      admin_company_detail: { Args: { _org_id: string }; Returns: Json }
      admin_delete_lead: { Args: { p_id: string }; Returns: Json }
      admin_documents_summary: {
        Args: { _limit?: number; _offset?: number }
        Returns: Json
      }
      admin_export_leads: { Args: { p_kind: string }; Returns: Json }
      admin_leads_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_list_companies: {
        Args: {
          _limit?: number
          _offset?: number
          _plan?: string
          _search?: string
          _status?: string
        }
        Returns: Json
      }
      admin_list_leads: {
        Args: {
          p_filter?: string
          p_limit?: number
          p_offset?: number
          p_search?: string
        }
        Returns: Json
      }
      admin_list_projects: {
        Args: {
          _limit?: number
          _offset?: number
          _search?: string
          _status?: string
        }
        Returns: Json
      }
      admin_list_subscriptions: {
        Args: {
          _limit?: number
          _offset?: number
          _search?: string
          _status?: string
        }
        Returns: Json
      }
      admin_list_users: {
        Args: {
          _limit?: number
          _offset?: number
          _plan?: string
          _search?: string
          _status?: string
        }
        Returns: Json
      }
      admin_log_action: {
        Args: {
          _action: string
          _details?: Json
          _status?: string
          _target_id?: string
          _target_type?: string
        }
        Returns: string
      }
      admin_moderate_post: {
        Args: { _hide: boolean; _post_id: string }
        Returns: boolean
      }
      admin_overview_series: {
        Args: { _days?: number; _metric: string }
        Returns: Json
      }
      admin_overview_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_set_ai_spend_settings: {
        Args: {
          p_alert_email?: string
          p_auto_pause_public_help?: boolean
          p_gbp_per_usd: number
          p_threshold_gbp: number
          p_warn_percent: number
        }
        Returns: Json
      }
      admin_set_company_status: {
        Args: { _org_id: string; _reason?: string; _status: string }
        Returns: boolean
      }
      admin_set_lead_status: {
        Args: { p_id: string; p_status: string }
        Returns: Json
      }
      admin_set_user_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      admin_set_user_status: {
        Args: { _active: boolean; _user_id: string }
        Returns: boolean
      }
      admin_social_stats: { Args: { _limit?: number }; Returns: Json }
      admin_support_overview: {
        Args: { _limit?: number; _offset?: number; _status?: string }
        Returns: Json
      }
      admin_system_health: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_tools_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_update_company: {
        Args: { _name?: string; _org_id: string; _plan?: string }
        Returns: boolean
      }
      ai_spend_alert_due: { Args: Record<PropertyKey, never>; Returns: Json }
      ai_spend_alert_finish: {
        Args: {
          p_error?: string
          p_level: string
          p_month: string
          p_ok: boolean
        }
        Returns: undefined
      }
      ai_spend_month: { Args: { p_month?: string }; Returns: Json }
      apply_stripe_payment_status: {
        Args: {
          p_event_id: string
          p_metadata: Json
          p_payment_method: string
          p_status: string
          p_stripe_payment_intent_id: string
          p_stripe_session_id: string
          p_token: string
        }
        Returns: boolean
      }
      apply_stripe_subscriber_state: {
        Args: {
          p_event_created: number
          p_event_id: string
          p_row: Json
          p_token: string
        }
        Returns: string
      }
      assert_self: { Args: { p_user_id: string }; Returns: undefined }
      assert_stripe_claim: {
        Args: { p_event_id: string; p_token: string }
        Returns: undefined
      }
      attach_ai_topup_session: {
        Args: { p_checkout_id: string; p_session_id: string }
        Returns: Json
      }
      audit_profile_access: {
        Args: { access_type?: string; accessed_user_id: string }
        Returns: undefined
      }
      begin_ai_topup_checkout: {
        Args: { p_pack_id: string; p_user_id: string }
        Returns: Json
      }
      check_2fa_rate_limit: { Args: { p_email: string }; Returns: boolean }
      check_and_deduct_ai_credit: {
        Args: {
          p_credits_to_deduct?: number
          p_feature?: string
          p_request_id?: string
          p_user_id: string
        }
        Returns: Json
      }
      check_trial_status: {
        Args: { user_id_param: string }
        Returns: {
          days_remaining: number
          is_trial_active: boolean
          trial_ends_at: string
          trial_expired: boolean
        }[]
      }
      claim_stripe_webhook_event: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_lease_seconds?: number
        }
        Returns: {
          result: string
          token: string
        }[]
      }
      cleanup_expired_2fa_codes: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      complete_stripe_webhook_event: {
        Args: { p_event_id: string; p_token: string }
        Returns: undefined
      }
      create_payment_record: {
        Args: {
          p_amount: number
          p_company_name?: string
          p_contact_number?: string
          p_currency?: string
          p_customer_email: string
          p_customer_name?: string
          p_item_name: string
          p_metadata?: Json
          p_payment_method?: string
          p_stripe_session_id: string
          p_user_id?: string
        }
        Returns: string
      }
      create_team_with_owner: { Args: { p_name: string }; Returns: string }
      data_rights_close_company: {
        Args: {
          p_check_only?: boolean
          p_company: string
          p_request?: string
          p_user: string
        }
        Returns: Json
      }
      data_rights_company_role: {
        Args: { p_company: string; p_user: string }
        Returns: string
      }
      data_rights_delete_account: {
        Args: { p_check_only?: boolean; p_request?: string; p_user: string }
        Returns: Json
      }
      data_rights_finish: {
        Args: { p_reason?: string; p_request: string; p_status: string }
        Returns: boolean
      }
      data_rights_take_slot: {
        Args: {
          p_company: string
          p_kind: string
          p_limit?: number
          p_user: string
        }
        Returns: {
          request_id: string
          result: string
        }[]
      }
      decrypt_banking_data: {
        Args: { encrypted_data: string }
        Returns: string
      }
      decrypt_integration_token: {
        Args: { encrypted_token: string }
        Returns: string
      }
      decrypt_payment_data: {
        Args: { encrypted_data: string }
        Returns: string
      }
      document_email_recent_counts: {
        Args: { _document_id: string; _since: string; _user_id: string }
        Returns: {
          document_count: number
          user_count: number
        }[]
      }
      email_unsubscribe: { Args: { _token: string }; Returns: undefined }
      encrypt_banking_data: { Args: { data: string }; Returns: string }
      encrypt_integration_token: { Args: { token: string }; Returns: string }
      encrypt_payment_data: { Args: { data: string }; Returns: string }
      ensure_user_has_org: { Args: { p_user_id?: string }; Returns: string }
      free_tools_write_ok: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      generate_due_notifications: { Args: { _limit?: number }; Returns: Json }
      get_advertisement_contact_info: {
        Args: { ad_id: string }
        Returns: {
          contact_email: string
          contact_phone: string
        }[]
      }
      get_ai_credits_info: { Args: { p_user_id?: string }; Returns: Json }
      get_bank_account_details: {
        Args: { p_account_id: string; p_user_id?: string }
        Returns: {
          account_number: string
          sort_code: string
        }[]
      }
      get_bank_accounts_safe: {
        Args: { p_user_id?: string }
        Returns: {
          account_id: string
          account_type: string
          available_balance: number
          balance: number
          created_at: string
          currency: string
          id: string
          is_active: boolean
          last_synced_at: string
          provider_name: string
        }[]
      }
      get_integration_tokens: {
        Args: { p_integration_name: string; p_user_id?: string }
        Returns: {
          access_token: string
          expires_at: string
          refresh_token: string
        }[]
      }
      get_invitation_by_token: {
        Args: { p_token: string }
        Returns: {
          accepted_at: string
          email: string
          expires_at: string
          id: string
          organization_id: string
          role: string
        }[]
      }
      get_notification_preferences: {
        Args: { p_user_id?: string }
        Returns: {
          due_reminder_hours: number
          email_project_update: boolean
          email_task_assigned: boolean
          email_task_comment: boolean
          email_task_completed: boolean
          email_task_due_reminder: boolean
          email_task_overdue: boolean
          email_task_status_changed: boolean
          email_weekly_digest: boolean
        }[]
      }
      get_payment_details_admin: {
        Args: { p_payment_id: string }
        Returns: {
          amount: number
          company_name: string
          contact_number: string
          created_at: string
          currency: string
          customer_email: string
          customer_name: string
          id: string
          item_name: string
          payment_method: string
          status: string
          stripe_session_id: string
        }[]
      }
      get_team_members_with_profiles: {
        Args: { p_team_id: string }
        Returns: Json
      }
      get_user_display_info: {
        Args: { p_user_id: string }
        Returns: {
          avatar_url: string
          display_name: string
          headline: string
          id: string
        }[]
      }
      get_user_integrations_safe: {
        Args: { p_user_id?: string }
        Returns: {
          connected_at: string
          created_at: string
          expires_at: string
          has_access_token: boolean
          has_refresh_token: boolean
          id: string
          integration_name: string
          is_connected: boolean
          metadata: Json
          updated_at: string
          user_id: string
        }[]
      }
      get_user_payments: {
        Args: { p_user_id?: string }
        Returns: {
          amount: number
          created_at: string
          currency: string
          id: string
          item_name: string
          payment_method: string
          status: string
          stripe_session_id: string
          updated_at: string
        }[]
      }
      get_user_projects: { Args: { p_user_id: string }; Returns: Json }
      get_user_staking_tier: {
        Args: { _user_id: string }
        Returns: {
          apy_percentage: number
          badge_color: string
          monthly_credits: number
          perks: Json
          tier_id: string
          tier_name: string
          total_staked: number
        }[]
      }
      get_user_teams: { Args: { p_user_id: string }; Returns: Json }
      grant_ai_topup: {
        Args: {
          p_amount_pence: number
          p_checkout_session_id: string
          p_pack_id: string
          p_payment_intent_id: string
          p_user_id: string
        }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hmrc_audit_events: {
        Args: { p_company: string; p_limit?: number }
        Returns: Json
      }
      hmrc_begin_vat_submission: {
        Args: {
          p_company: string
          p_environment: string
          p_figures: Json
          p_figures_hash: string
          p_limit?: number
          p_period_end: string
          p_period_key: string
          p_period_start: string
          p_request_id: string
          p_test_scenario: string
          p_user: string
          p_user_name: string
          p_vrn_last3: string
        }
        Returns: {
          result: string
          submission_id: string
        }[]
      }
      hmrc_can_manage: { Args: { p_company: string }; Returns: boolean }
      hmrc_claim_refresh: {
        Args: { p_company: string; p_environment: string; p_seconds?: number }
        Returns: boolean
      }
      hmrc_connection_status: { Args: { p_company: string }; Returns: Json }
      hmrc_consume_state: {
        Args: { p_state_hash: string; p_user: string }
        Returns: {
          company_id: string
          environment: string
        }[]
      }
      hmrc_customer_access_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          state: string
          updated_at: string
          updated_by_email: string
        }[]
      }
      hmrc_manage_allowed: {
        Args: { p_company: string; p_user: string }
        Returns: string
      }
      hmrc_purge_expired_audit: {
        Args: { p_dry_run?: boolean }
        Returns: {
          item: string
          rows: number
        }[]
      }
      hmrc_set_customer_access: { Args: { p_state: string }; Returns: string }
      hmrc_take_obligations_slot: {
        Args: {
          p_company: string
          p_environment: string
          p_kind: string
          p_limit?: number
          p_user: string
        }
        Returns: boolean
      }
      hmrc_take_read_slot: {
        Args: {
          p_company: string
          p_environment: string
          p_kind: string
          p_limit?: number
          p_user: string
        }
        Returns: boolean
      }
      hmrc_take_test_slot: {
        Args: {
          p_company: string
          p_environment: string
          p_kind: string
          p_limit?: number
          p_user: string
        }
        Returns: boolean
      }
      is_admin_or_owner: { Args: { _user_id: string }; Returns: boolean }
      is_demo_readonly: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_project_member: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      is_safe_profile_field: { Args: { field_name: string }; Returns: boolean }
      is_super_admin: { Args: { _user_id: string }; Returns: boolean }
      is_team_member: {
        Args: { _team_id: string; _user_id: string }
        Returns: boolean
      }
      lead_unsubscribe: { Args: { _token: string }; Returns: undefined }
      leave_access_ok: { Args: Record<PropertyKey, never>; Returns: boolean }
      leave_balance: {
        Args: { p_employee_id: string; p_leave_year?: number }
        Returns: Json
      }
      leave_calendar: {
        Args: { p_company_id: string; p_from: string; p_to: string }
        Returns: Json
      }
      leave_link_candidates: { Args: { p_company_id: string }; Returns: Json }
      leave_request_cancel: {
        Args: { p_note?: string; p_request_id: string }
        Returns: Json
      }
      leave_request_create: {
        Args: {
          p_employee_id: string
          p_end: string
          p_end_half?: string
          p_kind?: string
          p_note?: string
          p_start: string
          p_start_half?: string
        }
        Returns: Json
      }
      leave_request_decide: {
        Args: { p_decision: string; p_note?: string; p_request_id: string }
        Returns: Json
      }
      leave_settings_set: {
        Args: { p_company_id: string; p_start_month: number }
        Returns: Json
      }
      ledger_add_account: {
        Args: {
          p_code: string
          p_name: string
          p_org: string
          p_parent?: string
          p_type: string
        }
        Returns: string
      }
      ledger_auto_catch_up:
        | { Args: { p_org: string }; Returns: Json }
        | { Args: { p_org: string; p_switch: string }; Returns: Json }
      ledger_auto_preview: { Args: { p_org: string }; Returns: Json }
      ledger_auto_run: { Args: { p_org: string }; Returns: Json }
      ledger_auto_set:
        | { Args: { p_enabled: boolean; p_org: string }; Returns: Json }
        | {
            Args: { p_enabled: boolean; p_org: string; p_switch: string }
            Returns: Json
          }
      ledger_auto_status: { Args: { p_org: string }; Returns: Json }
      ledger_bank_account_save: {
        Args: {
          p_active?: boolean
          p_id: string
          p_last4?: string
          p_name: string
          p_org: string
        }
        Returns: Json
      }
      ledger_bank_ignore: {
        Args: { p_line: string; p_org: string; p_reason: string }
        Returns: Json
      }
      ledger_bank_import: {
        Args: {
          p_bank_account: string
          p_file_name: string
          p_org: string
          p_rows: Json
        }
        Returns: Json
      }
      ledger_bank_match: {
        Args: { p_line: string; p_org: string; p_posting: string }
        Returns: Json
      }
      ledger_bank_match_run: {
        Args: { p_bank_account: string; p_org: string }
        Returns: Json
      }
      ledger_bank_overview: {
        Args: {
          p_as_at?: string
          p_bank_account?: string
          p_org: string
          p_page?: number
        }
        Returns: Json
      }
      ledger_bank_post: {
        Args: {
          p_account: string
          p_idempotency_key?: string
          p_line: string
          p_org: string
        }
        Returns: Json
      }
      ledger_bank_post_many: {
        Args: { p_account: string; p_lines: string[]; p_org: string }
        Returns: Json
      }
      ledger_bank_unignore: {
        Args: { p_line: string; p_org: string }
        Returns: Json
      }
      ledger_bank_unmatch: {
        Args: { p_line: string; p_org: string }
        Returns: Json
      }
      ledger_bank_unpost: {
        Args: { p_line: string; p_org: string }
        Returns: Json
      }
      ledger_delete_account: { Args: { p_account: string }; Returns: undefined }
      ledger_post_journal: {
        Args: {
          p_entry_date: string
          p_idempotency_key?: string
          p_lines: Json
          p_memo: string
          p_org: string
          p_reason: string
          p_source_type?: string
        }
        Returns: Json
      }
      ledger_process_queue: {
        Args: { p_limit?: number; p_org?: string }
        Returns: Json
      }
      ledger_report_account_detail: {
        Args: { p_account: string; p_from: string; p_org: string; p_to: string }
        Returns: Json
      }
      ledger_report_balance_sheet: {
        Args: { p_as_of: string; p_org: string }
        Returns: {
          account_id: string
          balance: number
          balanced: boolean
          code: string
          is_active: boolean
          name: string
          type: string
        }[]
      }
      ledger_report_completeness: { Args: { p_org: string }; Returns: Json }
      ledger_report_profit_loss: {
        Args: { p_from: string; p_org: string; p_to: string }
        Returns: {
          account_id: string
          amount: number
          code: string
          is_active: boolean
          name: string
          type: string
        }[]
      }
      ledger_reverse_journal: {
        Args: { p_entry: string; p_entry_date?: string; p_reason: string }
        Returns: Json
      }
      ledger_seed_chart: { Args: { p_org: string }; Returns: number }
      ledger_setup: {
        Args: {
          p_mode: string
          p_opening?: Json
          p_org: string
          p_start_date: string
        }
        Returns: Json
      }
      ledger_status: { Args: { p_org: string }; Returns: Json }
      ledger_trial_balance: {
        Args: { p_as_of: string; p_org: string }
        Returns: {
          account_id: string
          code: string
          credit: number
          debit: number
          is_active: boolean
          name: string
          type: string
        }[]
      }
      ledger_update_account: {
        Args: {
          p_account: string
          p_code?: string
          p_is_active?: boolean
          p_name?: string
        }
        Returns: undefined
      }
      ledger_vat_registered_set: {
        Args: { p_from?: string; p_org: string; p_registered: boolean }
        Returns: Json
      }
      ledger_year_end_close: {
        Args: { p_acknowledge?: boolean; p_org: string; p_year_end: string }
        Returns: Json
      }
      ledger_year_end_preview: {
        Args: { p_org: string; p_year_end: string }
        Returns: Json
      }
      ledger_year_end_reopen: {
        Args: { p_org: string; p_year_end: string }
        Returns: Json
      }
      ledger_year_end_set: {
        Args: { p_day: number; p_month: number; p_org: string }
        Returns: Json
      }
      ledger_year_end_status: { Args: { p_org: string }; Returns: Json }
      list_master_access: {
        Args: Record<PropertyKey, never>
        Returns: {
          display_name: string
          email: string
          granted_at: string
          note: string
          user_id: string
        }[]
      }
      log_user_action: {
        Args: {
          p_action: string
          p_details?: Json
          p_ip_address?: unknown
          p_resource_id?: string
          p_resource_type: string
          p_user_agent?: string
          p_user_id: string
        }
        Returns: string
      }
      marketing_consent_record_signup: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      marketing_consent_set: {
        Args: { p_consented: boolean; p_source?: string }
        Returns: Json
      }
      marketing_create_followup_task: {
        Args: { _item_id: string; _organization_id: string }
        Returns: string
      }
      mfa_ok: { Args: Record<PropertyKey, never>; Returns: boolean }
      my_access_state: {
        Args: Record<PropertyKey, never>
        Returns: {
          days_left: number
          owner_name: string
          plan_key: string
          state: string
          subscription_status: string
          trial_ends_at: string
          via: string
        }[]
      }
      onboarding_email_status: {
        Args: { _org: string }
        Returns: {
          invitation_id: string
          kind: string
          status: string
          updated_at: string
        }[]
      }
      onboarding_outbox_claim: {
        Args: { _limit?: number }
        Returns: {
          attempts: number
          company: string
          id: string
          kind: string
          organization_id: string
          recipient_email: string
          role: string
          token: string
        }[]
      }
      onboarding_outbox_finish: {
        Args: { _id: string; _outcome: string; _reply: string }
        Returns: undefined
      }
      org_accept_invitation: { Args: { _token: string }; Returns: string }
      org_invitation_preview: {
        Args: { _token: string }
        Returns: {
          company: string
          email_matches: boolean
          masked_email: string
          role: string
          state: string
        }[]
      }
      org_invitation_token: { Args: { _invitation: string }; Returns: string }
      org_invite_member: {
        Args: { _email: string; _org: string; _role: string }
        Returns: {
          invitation_id: string
          outcome: string
          token: string
        }[]
      }
      org_manage_invitation: {
        Args: { _action: string; _invitation: string }
        Returns: undefined
      }
      org_seat_summary: {
        Args: { _org: string }
        Returns: {
          admin_limit: number
          admin_pending: number
          admin_used: number
          basis: string
          enforced: boolean
          pending: number
          pooled_companies: number
          seat_limit: number
          used: number
        }[]
      }
      organization_region_get: { Args: { p_org: string }; Returns: Json }
      organization_region_set: {
        Args: {
          p_country: string
          p_org: string
          p_sales_tax_default?: boolean
          p_us_local_rate?: number
          p_us_state?: string
        }
        Returns: Json
      }
      owns_team: {
        Args: { _team_id: string; _user_id: string }
        Returns: boolean
      }
      platform_set_billing_owner: {
        Args: { _note: string; _org: string; _user: string }
        Returns: undefined
      }
      preview_user_emissions: {
        Args: { _user_id: string }
        Returns: {
          emission_per_second: number
          next_claim_available_at: string
          pool_id: string
          pool_name: string
          pool_remaining: number
          total_weighted_stake: number
          user_emission_per_day: number
          user_pending_since_last_claim: number
          user_share_percent: number
          user_weighted_stake: number
        }[]
      }
      public_help_ai_done: {
        Args: {
          p_completion_tokens: number
          p_prompt_tokens: number
          p_visitor: string
        }
        Returns: undefined
      }
      public_help_ai_paused: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      public_help_ai_take: {
        Args: {
          p_in_flight_seconds: number
          p_ip: string
          p_ip_max: number
          p_min_gap_seconds: number
          p_total_max: number
          p_visitor: string
          p_visitor_max: number
        }
        Returns: Json
      }
      public_lead_submit: {
        Args: {
          p_consent_version: string
          p_email: string
          p_ip: string
          p_ip_max: number
          p_language: string
          p_marketing: boolean
          p_name: string
          p_source: string
          p_total_max: number
          p_visitor: string
        }
        Returns: Json
      }
      public_lead_touch: {
        Args: { p_question: string; p_visitor: string }
        Returns: boolean
      }
      public_leads_purge: { Args: Record<PropertyKey, never>; Returns: number }
      public_leads_retention_months: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      queue_trial_emails: { Args: Record<PropertyKey, never>; Returns: number }
      record_ai_usage: {
        Args: {
          p_completion_tokens: number
          p_doc_type: string
          p_feature: string
          p_model: string
          p_prompt_tokens: number
          p_request_id: string
          p_user_id: string
        }
        Returns: Json
      }
      refund_ai_credit: {
        Args: {
          p_credits?: number
          p_feature?: string
          p_request_id?: string
          p_user_id: string
        }
        Returns: Json
      }
      release_stripe_webhook_event: {
        Args: { p_error: string; p_event_id: string; p_token: string }
        Returns: undefined
      }
      require_aal2_admin: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      require_aal2_if_enrolled: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      resolve_active_organization: {
        Args: { p_requested?: string }
        Returns: string
      }
      rota_can_add_employee: { Args: { p_org_id: string }; Returns: boolean }
      rota_employee_link: {
        Args: { p_employee_id: string; p_user_id: string }
        Returns: Json
      }
      set_master_access: {
        Args: { _enabled: boolean; _note?: string; _user_id: string }
        Returns: Json
      }
      store_bank_account: {
        Args: {
          p_account_id: string
          p_account_number?: string
          p_account_type: string
          p_available_balance?: number
          p_balance?: number
          p_currency?: string
          p_provider_id: string
          p_provider_name: string
          p_sort_code?: string
          p_user_id?: string
        }
        Returns: string
      }
      store_integration_tokens: {
        Args: {
          p_access_token: string
          p_expires_at?: string
          p_integration_name: string
          p_metadata?: Json
          p_refresh_token?: string
          p_user_id?: string
        }
        Returns: string
      }
      support_add_attachment: {
        Args: {
          _internal: boolean
          _message: string
          _mime: string
          _name: string
          _path: string
          _size: number
          _ticket: string
        }
        Returns: string
      }
      support_add_message: {
        Args: {
          _body: string
          _client_request_id: string
          _internal: boolean
          _ticket: string
        }
        Returns: string
      }
      support_can_view_ticket: { Args: { _ticket: string }; Returns: boolean }
      support_claim_invitations: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      support_create_ticket: {
        Args: {
          _category: string
          _client_request_id: string
          _description: string
          _org: string
          _priority: string
          _subject: string
        }
        Returns: string
      }
      support_feedback_submitted: {
        Args: { _ticket: string }
        Returns: boolean
      }
      support_is_agent: { Args: { _org: string }; Returns: boolean }
      support_is_customer: { Args: { _org: string }; Returns: boolean }
      support_is_manager: { Args: { _org: string }; Returns: boolean }
      support_notify: {
        Args: { _msg: string; _title: string; _user: string }
        Returns: undefined
      }
      support_outbox_claim: {
        Args: { _limit?: number }
        Returns: {
          attempts: number
          feedback_enabled: boolean
          id: string
          kind: string
          organization_id: string
          recipient_user_id: string
          reference: string
          reply_body: string
          subject: string
          support_name: string
          ticket_id: string
          ticket_status: string
        }[]
      }
      support_outbox_finish: {
        Args: { _id: string; _outcome: string; _reply: string }
        Returns: undefined
      }
      support_submit_feedback: {
        Args: { _comment: string; _rating: number; _ticket: string }
        Returns: undefined
      }
      support_update_ticket: {
        Args: {
          _assignee: string
          _category: string
          _priority: string
          _set_assignee: boolean
          _status: string
          _ticket: string
        }
        Returns: undefined
      }
      template_usage_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_count: number
          previews: number
          slug: string
          use_clicks: number
          views: number
        }[]
      }
      time_pause: { Args: Record<PropertyKey, never>; Returns: Json }
      time_resume: { Args: Record<PropertyKey, never>; Returns: Json }
      time_start: {
        Args: {
          p_billable?: boolean
          p_company_id?: string
          p_description?: string
          p_hourly_rate_pence?: number
          p_project_id?: string
        }
        Returns: Json
      }
      time_stop: {
        Args: { p_confirm_short?: boolean; p_ended_at?: string }
        Returns: Json
      }
      time_summary: { Args: { p_from: string; p_to: string }; Returns: Json }
      time_tracker_access_ok: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      trial_email_claim: {
        Args: { _limit?: number }
        Returns: {
          attempts: number
          days_left: number
          first_name: string
          id: string
          kind: string
          recipient_email: string
          trial_ends_at: string
          unsubscribe_token: string
        }[]
      }
      trial_email_finish: {
        Args: { _id: string; _outcome: string; _reply: string }
        Returns: undefined
      }
      update_payment_status: {
        Args: {
          p_metadata?: Json
          p_payment_method?: string
          p_status: string
          p_stripe_payment_intent_id?: string
          p_stripe_session_id?: string
        }
        Returns: boolean
      }
      user_can_access_project: {
        Args: { check_user_id?: string; project_id: string }
        Returns: boolean
      }
      user_is_organization_admin: {
        Args: { check_user_id?: string; org_id: string }
        Returns: boolean
      }
      user_is_organization_member: {
        Args: { check_user_id?: string; org_id: string }
        Returns: boolean
      }
      user_is_organization_owner: {
        Args: { check_user_id?: string; org_id: string }
        Returns: boolean
      }
      user_owns_project: {
        Args: { check_user_id?: string; project_id: string }
        Returns: boolean
      }
      users_share_organization: {
        Args: { _a: string; _b: string }
        Returns: boolean
      }
      vat_company_records_summary: {
        Args: { p_from: string; p_organization_id: string; p_to: string }
        Returns: {
          included: number
          left_out_not_gbp: number
          left_out_not_recorded: number
          net: number
          record_type: string
          vat: number
        }[]
      }
      vat_company_return_preview: {
        Args: { p_from: string; p_organization_id: string; p_to: string }
        Returns: {
          net: number
          reason: string
          records: number
          row_kind: string
          source: string
          treatment: string
          vat: number
          vat_not_reclaimable: number
        }[]
      }
      vat_records_needing_attention: {
        Args: { p_organization_id?: string }
        Returns: {
          needing: number
          record_type: string
          scope: string
        }[]
      }
      void_ai_topup: {
        Args: {
          p_checkout_session_id: string
          p_payment_intent_id: string
          p_reason?: string
        }
        Returns: Json
      }
      wave1_list_reconcilable_projects: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          project_id: string
          project_name: string
          task_count: number
        }[]
      }
      wave1_reconcile_project: {
        Args: { p_organization_id: string; p_project_id: string }
        Returns: Json
      }
      wave1_sole_org: { Args: { p_user: string }; Returns: string }
    }
    Enums: {
      app_role:
        | "owner"
        | "admin"
        | "moderator"
        | "user"
        | "manager"
        | "super_admin"
      business_category:
        | "startup"
        | "marketing"
        | "finance"
        | "legal"
        | "operations"
        | "hr"
        | "sales"
        | "technology"
        | "networking"
        | "general"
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
    Enums: {
      app_role: [
        "owner",
        "admin",
        "moderator",
        "user",
        "manager",
        "super_admin",
      ],
      business_category: [
        "startup",
        "marketing",
        "finance",
        "legal",
        "operations",
        "hr",
        "sales",
        "technology",
        "networking",
        "general",
      ],
    },
  },
} as const
