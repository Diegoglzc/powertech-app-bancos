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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      account_allowed_categories: {
        Row: {
          account_id: string
          category_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          category_id: string
          created_at?: string
          id?: string
        }
        Update: {
          account_id?: string
          category_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_allowed_categories_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_allowed_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "movement_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      adf_config: {
        Row: {
          created_at: string
          distribution_method: string
          id: string
          month: number
          total_adf_amount: number
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          distribution_method?: string
          id?: string
          month: number
          total_adf_amount?: number
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          distribution_method?: string
          id?: string
          month?: number
          total_adf_amount?: number
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      bank_accounts: {
        Row: {
          account_alias: string
          account_number: string
          account_type: Database["public"]["Enums"]["account_type"]
          bank_id: string
          created_at: string
          credit_limit: number | null
          currency: Database["public"]["Enums"]["currency_type"]
          current_balance: number
          id: string
          initial_balance: number
          initial_balance_date: string | null
          is_active: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_alias: string
          account_number: string
          account_type?: Database["public"]["Enums"]["account_type"]
          bank_id: string
          created_at?: string
          credit_limit?: number | null
          currency?: Database["public"]["Enums"]["currency_type"]
          current_balance?: number
          id?: string
          initial_balance?: number
          initial_balance_date?: string | null
          is_active?: boolean
          updated_at?: string
        }
        Update: {
          account_alias?: string
          account_number?: string
          account_type?: Database["public"]["Enums"]["account_type"]
          bank_id?: string
          created_at?: string
          credit_limit?: number | null
          currency?: Database["public"]["Enums"]["currency_type"]
          current_balance?: number
          id?: string
          initial_balance?: number
          initial_balance_date?: string | null
          is_active?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_accounts_bank_id_fkey"
            columns: ["bank_id"]
            isOneToOne: false
            referencedRelation: "banks"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_movements: {
        Row: {
          account_id: string
          amount: number
          balance_after: number
          bank_description: string | null
          category_id: string | null
          client_id: string | null
          contact_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_identified: boolean
          movement_date: string
          reference: string | null
          source: string
          statement_import_id: string | null
          type: Database["public"]["Enums"]["movement_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount: number
          balance_after: number
          bank_description?: string | null
          category_id?: string | null
          client_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_identified?: boolean
          movement_date?: string
          reference?: string | null
          source?: string
          statement_import_id?: string | null
          type: Database["public"]["Enums"]["movement_type"]
          updated_at?: string
        }
        Update: {
          account_id?: string
          amount?: number
          balance_after?: number
          bank_description?: string | null
          category_id?: string | null
          client_id?: string | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_identified?: boolean
          movement_date?: string
          reference?: string | null
          source?: string
          statement_import_id?: string | null
          type?: Database["public"]["Enums"]["movement_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_movements_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_movements_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "movement_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_movements_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_movements_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_movements_statement_import_id_fkey"
            columns: ["statement_import_id"]
            isOneToOne: false
            referencedRelation: "bank_statement_imports"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_statement_imports: {
        Row: {
          account_id: string
          closing_balance: number | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          extracted_count: number
          file_name: string | null
          file_path: string | null
          file_sha256: string | null
          id: string
          opening_balance: number | null
          period_end: string | null
          period_start: string | null
          saved_count: number
          skipped_count: number
          status: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          closing_balance?: number | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          extracted_count?: number
          file_name?: string | null
          file_path?: string | null
          file_sha256?: string | null
          id?: string
          opening_balance?: number | null
          period_end?: string | null
          period_start?: string | null
          saved_count?: number
          skipped_count?: number
          status?: string
        }
        Update: {
          account_id?: string
          closing_balance?: number | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          extracted_count?: number
          file_name?: string | null
          file_path?: string | null
          file_sha256?: string | null
          id?: string
          opening_balance?: number | null
          period_end?: string | null
          period_start?: string | null
          saved_count?: number
          skipped_count?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_statement_imports_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      banks: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      branches: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      cash_flow_entries: {
        Row: {
          account_id: string
          amount: number
          category_id: string | null
          contact_id: string | null
          created_at: string
          description: string | null
          executed_date: string | null
          id: string
          is_executed: boolean
          movement_id: string | null
          scheduled_date: string
          type: Database["public"]["Enums"]["movement_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount: number
          category_id?: string | null
          contact_id?: string | null
          created_at?: string
          description?: string | null
          executed_date?: string | null
          id?: string
          is_executed?: boolean
          movement_id?: string | null
          scheduled_date: string
          type: Database["public"]["Enums"]["movement_type"]
          updated_at?: string
        }
        Update: {
          account_id?: string
          amount?: number
          category_id?: string | null
          contact_id?: string | null
          created_at?: string
          description?: string | null
          executed_date?: string | null
          id?: string
          is_executed?: boolean
          movement_id?: string | null
          scheduled_date?: string
          type?: Database["public"]["Enums"]["movement_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_flow_entries_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_flow_entries_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "movement_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_flow_entries_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_flow_entries_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: false
            referencedRelation: "bank_movements"
            referencedColumns: ["id"]
          },
        ]
      }
      client_contacts: {
        Row: {
          client_id: string
          created_at: string
          department: string | null
          email: string | null
          id: string
          is_active: boolean
          is_primary: boolean
          name: string
          phone: string | null
          plant: string | null
          position: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          department?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          is_primary?: boolean
          name: string
          phone?: string | null
          plant?: string | null
          position?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          department?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          is_primary?: boolean
          name?: string
          phone?: string | null
          plant?: string | null
          position?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_contacts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          branch: string | null
          city: string | null
          created_at: string
          email: string | null
          exterior_number: string | null
          id: string
          interior_number: string | null
          is_active: boolean
          name: string
          neighborhood: string | null
          person_type: string | null
          phone: string | null
          postal_code: string | null
          requires_counterreceipt: boolean
          requires_portal_entry: boolean
          requires_review: boolean
          rfc: string | null
          state: string | null
          street: string | null
          tax_regime: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          exterior_number?: string | null
          id?: string
          interior_number?: string | null
          is_active?: boolean
          name: string
          neighborhood?: string | null
          person_type?: string | null
          phone?: string | null
          postal_code?: string | null
          requires_counterreceipt?: boolean
          requires_portal_entry?: boolean
          requires_review?: boolean
          rfc?: string | null
          state?: string | null
          street?: string | null
          tax_regime?: string | null
          updated_at?: string
        }
        Update: {
          branch?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          exterior_number?: string | null
          id?: string
          interior_number?: string | null
          is_active?: boolean
          name?: string
          neighborhood?: string | null
          person_type?: string | null
          phone?: string | null
          postal_code?: string | null
          requires_counterreceipt?: boolean
          requires_portal_entry?: boolean
          requires_review?: boolean
          rfc?: string | null
          state?: string | null
          street?: string | null
          tax_regime?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      collaborators: {
        Row: {
          branch_id: string
          created_at: string
          deactivated_at: string | null
          department: string | null
          email: string | null
          id: string
          is_active: boolean
          is_seller: boolean
          manages_petty_cash: boolean
          name: string
          payment_scheme: string
          phone: string | null
          position: string | null
          receives_loans: boolean
          updated_at: string
          uses_travel_expenses: boolean
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          deactivated_at?: string | null
          department?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          is_seller?: boolean
          manages_petty_cash?: boolean
          name: string
          payment_scheme?: string
          phone?: string | null
          position?: string | null
          receives_loans?: boolean
          updated_at?: string
          uses_travel_expenses?: boolean
        }
        Update: {
          branch_id?: string
          created_at?: string
          deactivated_at?: string | null
          department?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          is_seller?: boolean
          manages_petty_cash?: boolean
          name?: string
          payment_scheme?: string
          phone?: string | null
          position?: string | null
          receives_loans?: boolean
          updated_at?: string
          uses_travel_expenses?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "collaborators_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_email_templates: {
        Row: {
          body: string
          created_at: string
          id: string
          subject: string
          template_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          subject: string
          template_type: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          subject?: string
          template_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      collection_notification_settings: {
        Row: {
          created_at: string
          email_addresses: string[] | null
          id: string
          is_enabled: boolean
          setting_type: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_addresses?: string[] | null
          id?: string
          is_enabled?: boolean
          setting_type: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email_addresses?: string[] | null
          id?: string
          is_enabled?: boolean
          setting_type?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      collection_notifications: {
        Row: {
          created_at: string
          id: string
          invoice_id: string | null
          is_read: boolean
          message: string
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          invoice_id?: string | null
          is_read?: boolean
          message: string
          title: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invoice_id?: string | null
          is_read?: boolean
          message?: string
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_notifications_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      company_settings: {
        Row: {
          accent_color: string | null
          created_at: string
          id: string
          logo_url: string | null
          primary_color: string | null
          secondary_color: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string | null
          created_at?: string
          id?: string
          logo_url?: string | null
          primary_color?: string | null
          secondary_color?: string | null
          updated_at?: string
        }
        Update: {
          accent_color?: string | null
          created_at?: string
          id?: string
          logo_url?: string | null
          primary_color?: string | null
          secondary_color?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      contacts: {
        Row: {
          address: string | null
          bank_account: string | null
          created_at: string
          credit_limit: number | null
          deactivated_at: string | null
          email: string | null
          id: string
          is_active: boolean
          is_tax_entity: boolean
          name: string
          payment_terms: string | null
          phone: string | null
          requires_counterreceipt: boolean
          requires_portal_entry: boolean
          requires_review: boolean
          rfc: string | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          bank_account?: string | null
          created_at?: string
          credit_limit?: number | null
          deactivated_at?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          is_tax_entity?: boolean
          name: string
          payment_terms?: string | null
          phone?: string | null
          requires_counterreceipt?: boolean
          requires_portal_entry?: boolean
          requires_review?: boolean
          rfc?: string | null
          type: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          bank_account?: string | null
          created_at?: string
          credit_limit?: number | null
          deactivated_at?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          is_tax_entity?: boolean
          name?: string
          payment_terms?: string | null
          phone?: string | null
          requires_counterreceipt?: boolean
          requires_portal_entry?: boolean
          requires_review?: boolean
          rfc?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      exchange_rates: {
        Row: {
          created_at: string
          id: string
          rate_date: string
          source: string
          usd_to_mxn: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          rate_date: string
          source?: string
          usd_to_mxn: number
        }
        Update: {
          created_at?: string
          id?: string
          rate_date?: string
          source?: string
          usd_to_mxn?: number
        }
        Relationships: []
      }
      invoice_documents: {
        Row: {
          created_at: string
          document_type: string
          file_name: string
          file_path: string | null
          file_size: number | null
          file_url: string
          id: string
          invoice_id: string
          updated_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_type: string
          file_name: string
          file_path?: string | null
          file_size?: number | null
          file_url: string
          id?: string
          invoice_id: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          document_type?: string
          file_name?: string
          file_path?: string | null
          file_size?: number | null
          file_url?: string
          id?: string
          invoice_id?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_documents_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount: number
          branch_id: string | null
          client_id: string | null
          collaborator_id: string | null
          collection_date: string | null
          contact_id: string | null
          counterreceipt_complete: boolean
          created_at: string
          created_by: string | null
          currency: Database["public"]["Enums"]["currency_type"]
          documentation_complete: boolean
          due_date: string
          id: string
          invoice_number: string
          issue_date: string
          notes: string | null
          paid_amount: number
          payment_status: string
          portal_complete: boolean
          purchase_order: string | null
          review_complete: boolean
          seller_id: string | null
          status: Database["public"]["Enums"]["invoice_status"]
          updated_at: string
          uuid_sat: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          branch_id?: string | null
          client_id?: string | null
          collaborator_id?: string | null
          collection_date?: string | null
          contact_id?: string | null
          counterreceipt_complete?: boolean
          created_at?: string
          created_by?: string | null
          currency?: Database["public"]["Enums"]["currency_type"]
          documentation_complete?: boolean
          due_date: string
          id?: string
          invoice_number: string
          issue_date: string
          notes?: string | null
          paid_amount?: number
          payment_status?: string
          portal_complete?: boolean
          purchase_order?: string | null
          review_complete?: boolean
          seller_id?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          updated_at?: string
          uuid_sat?: string | null
        }
        Update: {
          amount?: number
          branch_id?: string | null
          client_id?: string | null
          collaborator_id?: string | null
          collection_date?: string | null
          contact_id?: string | null
          counterreceipt_complete?: boolean
          created_at?: string
          created_by?: string | null
          currency?: Database["public"]["Enums"]["currency_type"]
          documentation_complete?: boolean
          due_date?: string
          id?: string
          invoice_number?: string
          issue_date?: string
          notes?: string | null
          paid_amount?: number
          payment_status?: string
          portal_complete?: boolean
          purchase_order?: string | null
          review_complete?: boolean
          seller_id?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          updated_at?: string
          uuid_sat?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_collaborator_id_fkey"
            columns: ["collaborator_id"]
            isOneToOne: false
            referencedRelation: "collaborators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "collaborators"
            referencedColumns: ["id"]
          },
        ]
      }
      movement_categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          input_mode: string | null
          is_active: boolean
          name: string
          tax_suppliers_only: boolean
          type: Database["public"]["Enums"]["movement_type"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          input_mode?: string | null
          is_active?: boolean
          name: string
          tax_suppliers_only?: boolean
          type: Database["public"]["Enums"]["movement_type"]
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          input_mode?: string | null
          is_active?: boolean
          name?: string
          tax_suppliers_only?: boolean
          type?: Database["public"]["Enums"]["movement_type"]
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_read: boolean
          message: string
          title: string
          type: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_read?: boolean
          message: string
          title: string
          type: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_read?: boolean
          message?: string
          title?: string
          type?: string
          user_id?: string | null
        }
        Relationships: []
      }
      payroll_employees: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      performance_costs: {
        Row: {
          amount: number
          branch_id: string
          category: string
          created_at: string
          id: string
          period_id: string
          subcategory: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          branch_id: string
          category: string
          created_at?: string
          id?: string
          period_id: string
          subcategory?: string | null
        }
        Update: {
          amount?: number
          branch_id?: string
          category?: string
          created_at?: string
          id?: string
          period_id?: string
          subcategory?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "performance_costs_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_costs_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "performance_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_expenses: {
        Row: {
          amount: number
          branch_id: string
          category: string
          created_at: string
          id: string
          period_id: string
          seller_id: string | null
          subcategory: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          branch_id: string
          category: string
          created_at?: string
          id?: string
          period_id: string
          seller_id?: string | null
          subcategory?: string | null
        }
        Update: {
          amount?: number
          branch_id?: string
          category?: string
          created_at?: string
          id?: string
          period_id?: string
          seller_id?: string | null
          subcategory?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "performance_expenses_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_expenses_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "performance_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_expenses_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "collaborators"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_periods: {
        Row: {
          branch_id: string
          created_at: string
          id: string
          month: number
          status: string
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          created_at?: string
          id?: string
          month: number
          status?: string
          updated_at?: string
          year: number
        }
        Update: {
          branch_id?: string
          created_at?: string
          id?: string
          month?: number
          status?: string
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "performance_periods_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_sales: {
        Row: {
          amount: number
          branch_id: string
          client_name: string
          cost: number
          created_at: string
          currency: string
          id: string
          period_id: string
          product_name: string | null
          sale_type: string
          seller_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          branch_id: string
          client_name: string
          cost?: number
          created_at?: string
          currency?: string
          id?: string
          period_id: string
          product_name?: string | null
          sale_type?: string
          seller_id?: string | null
        }
        Update: {
          amount?: number
          branch_id?: string
          client_name?: string
          cost?: number
          created_at?: string
          currency?: string
          id?: string
          period_id?: string
          product_name?: string | null
          sale_type?: string
          seller_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "performance_sales_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_sales_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "performance_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_sales_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "collaborators"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          is_approved: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          is_approved?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          is_approved?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      recurring_charge_instances: {
        Row: {
          actual_amount: number | null
          created_at: string
          due_date: string
          expected_amount: number
          id: string
          movement_id: string | null
          notes: string | null
          paid_date: string | null
          recurring_charge_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_amount?: number | null
          created_at?: string
          due_date: string
          expected_amount: number
          id?: string
          movement_id?: string | null
          notes?: string | null
          paid_date?: string | null
          recurring_charge_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          actual_amount?: number | null
          created_at?: string
          due_date?: string
          expected_amount?: number
          id?: string
          movement_id?: string | null
          notes?: string | null
          paid_date?: string | null
          recurring_charge_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_charge_instances_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: false
            referencedRelation: "bank_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_charge_instances_recurring_charge_id_fkey"
            columns: ["recurring_charge_id"]
            isOneToOne: false
            referencedRelation: "recurring_charges"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_charges: {
        Row: {
          account_id: string
          amount: number
          category_id: string | null
          contact_id: string
          created_at: string
          created_by: string | null
          currency: Database["public"]["Enums"]["currency_type"]
          description: string
          end_date: string | null
          id: string
          is_active: boolean
          is_approved: boolean
          is_automatic: boolean
          payment_day: number
          periodicity: string
          start_date: string
          status: string
          status_changed_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount: number
          category_id?: string | null
          contact_id: string
          created_at?: string
          created_by?: string | null
          currency?: Database["public"]["Enums"]["currency_type"]
          description: string
          end_date?: string | null
          id?: string
          is_active?: boolean
          is_approved?: boolean
          is_automatic?: boolean
          payment_day: number
          periodicity: string
          start_date: string
          status?: string
          status_changed_at?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string
          amount?: number
          category_id?: string | null
          contact_id?: string
          created_at?: string
          created_by?: string | null
          currency?: Database["public"]["Enums"]["currency_type"]
          description?: string
          end_date?: string | null
          id?: string
          is_active?: boolean
          is_approved?: boolean
          is_automatic?: boolean
          payment_day?: number
          periodicity?: string
          start_date?: string
          status?: string
          status_changed_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_charges_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_charges_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "movement_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_charges_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      report_history: {
        Row: {
          client_id: string | null
          created_at: string
          created_by: string | null
          expires_at: string
          file_path: string | null
          file_url: string | null
          filters: NonNullable<Json>
          id: string
          name: string
          seller_id: string | null
          sent_at: string | null
          sent_to_email: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          file_path?: string | null
          file_url?: string | null
          filters?: NonNullable<Json>
          id?: string
          name: string
          seller_id?: string | null
          sent_at?: string | null
          sent_to_email?: string | null
          type: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          file_path?: string | null
          file_url?: string | null
          filters?: NonNullable<Json>
          id?: string
          name?: string
          seller_id?: string | null
          sent_at?: string | null
          sent_to_email?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_history_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_history_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "collaborators"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_budgets: {
        Row: {
          branch_id: string
          budget_amount: number
          created_at: string
          id: string
          line_type: string
          period_id: string
          seller_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          budget_amount?: number
          created_at?: string
          id?: string
          line_type?: string
          period_id: string
          seller_id?: string | null
          updated_at?: string
        }
        Update: {
          branch_id?: string
          budget_amount?: number
          created_at?: string
          id?: string
          line_type?: string
          period_id?: string
          seller_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_budgets_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_budgets_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "performance_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_budgets_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "collaborators"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_bank_movements_batch: {
        Args: { p_account_id: string; p_import: Json; p_rows: Json }
        Returns: Json
      }
      generate_recurring_charge_instances: {
        Args: { _charge_id?: string; _from?: string }
        Returns: number
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_approved_user: { Args: { _user_id: string }; Returns: boolean }
      sync_recurring_charge_instances: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
    }
    Enums: {
      account_type: "checking" | "savings" | "credit" | "investment"
      app_role: "admin" | "user"
      currency_type: "MXN" | "USD" | "EUR"
      invoice_document_type:
        | "xml"
        | "pdf"
        | "payment_proof"
        | "credit_note"
        | "contract"
        | "purchase_order"
        | "other"
      invoice_status: "pending" | "partial" | "paid" | "cancelled"
      movement_type: "income" | "expense" | "transfer"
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
      account_type: ["checking", "savings", "credit", "investment"],
      app_role: ["admin", "user"],
      currency_type: ["MXN", "USD", "EUR"],
      invoice_document_type: [
        "xml",
        "pdf",
        "payment_proof",
        "credit_note",
        "contract",
        "purchase_order",
        "other",
      ],
      invoice_status: ["pending", "partial", "paid", "cancelled"],
      movement_type: ["income", "expense", "transfer"],
    },
  },
} as const
