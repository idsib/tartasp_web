/**
 * Database types for Supabase.
 *
 * PLACEHOLDER — regenerated from PostgreSQL by `npm run db:types`, which runs
 * `supabase gen types typescript --local`. Until a local Supabase stack is up
 * and running, this hand-written version mirrors migrations 0001-0009
 * (supabase/migrations) so the server layer is type-safe for reads.
 *
 * Conventions used throughout:
 *  - money: `number`, in MINOR UNITS (cents). See src/lib/core/money.ts.
 *  - timestamps: `string`, ISO 8601.
 *  - dates: `string`, `yyyy-mm-dd`.
 *  - `Row` is accurate. `Insert`/`Update` are deliberately permissive
 *    (every field optional) pending regeneration; the strict versions land
 *    the moment `db:types` runs.
 *  - `Relationships` is required by postgrest-js' `GenericTable`; it stays
 *    empty until regeneration fills in the foreign-key metadata.
 */

/**
 * Permissive write shape, used until `npm run db:types` regenerates this file
 * from PostgreSQL (which produces the strict Insert/Update types).
 */
type Loose<RowType> = {
	[K in keyof RowType]?: RowType[K];
};

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
	public: {
		Tables: {
			roles: {
				Row: {
					id: string;
					code: 'admin' | 'manager' | 'pastry_chef' | 'baker' | 'sales' | 'accountant';
					name: string;
					description: string | null;
					permissions: string[];
					sort_order: number;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['roles']['Row']>;
				Update: Loose<Database['public']['Tables']['roles']['Row']>;
				Relationships: [];
			};
			profiles: {
				Row: {
					id: string;
					full_name: string;
					role_id: string | null;
					phone: string | null;
					avatar_url: string | null;
					active: boolean;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['profiles']['Row']>;
				Update: Loose<Database['public']['Tables']['profiles']['Row']>;
				Relationships: [];
			};
			categories: {
				Row: {
					id: string;
					name: string;
					slug: string;
					parent_id: string | null;
					sort_order: number;
					icon: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['categories']['Row']>;
				Update: Loose<Database['public']['Tables']['categories']['Row']>;
				Relationships: [];
			};
			products: {
				Row: {
					id: string;
					sku: string;
					name: string;
					description: string | null;
					category_id: string | null;
					kind: 'cake' | 'tart' | 'pastry' | 'semi_elaborated' | 'beverage' | 'other';
					price: number;
					tax_rate: number;
					batch_size: number;
					active_recipe_id: string | null;
					image_url: string | null;
					needs_cold_chain: boolean;
					active: boolean;
					/** Soft delete: removed from pickers, kept for history. */
					deleted_at: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['products']['Row']>;
				Update: Loose<Database['public']['Tables']['products']['Row']>;
				Relationships: [];
			};
			ingredients: {
				Row: {
					id: string;
					sku: string;
					name: string;
					category_id: string | null;
					unit: 'g' | 'kg' | 'ml' | 'l' | 'unit' | 'dozen';
					unit_cost: number;
					min_stock: number;
					barcode: string | null;
					storage_note: string | null;
					active: boolean;
					created_at: string;
					updated_at: string;
					deleted_at: string | null;
				};
				Insert: Loose<Database['public']['Tables']['ingredients']['Row']>;
				Update: Loose<Database['public']['Tables']['ingredients']['Row']>;
				Relationships: [];
			};
			warehouses: {
				Row: {
					id: string;
					code: string;
					name: string;
					address: string | null;
					is_default: boolean;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['warehouses']['Row']>;
				Update: Loose<Database['public']['Tables']['warehouses']['Row']>;
				Relationships: [];
			};
			stock_movements: {
				Row: {
					id: string;
					ingredient_id: string;
					warehouse_id: string;
					type:
						| 'purchase'
						| 'adjustment'
						| 'consumption'
						| 'waste'
						| 'transfer_in'
						| 'transfer_out'
						| 'return'
						| 'count';
					quantity: number;
					unit_cost: number | null;
					ref_type: string | null;
					ref_id: string | null;
					occurred_at: string;
					created_by: string | null;
					notes: string | null;
					created_at: string;
					updated_at: string;
					deleted_at: string | null;
				};
				Insert: Loose<Database['public']['Tables']['stock_movements']['Row']>;
				Update: Loose<Database['public']['Tables']['stock_movements']['Row']>;
				Relationships: [];
			};
			stock_balances: {
				Row: {
					ingredient_id: string;
					warehouse_id: string;
					on_hand: number;
					reserved: number;
					last_movement_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['stock_balances']['Row']>;
				Update: Loose<Database['public']['Tables']['stock_balances']['Row']>;
				Relationships: [];
			};
			waste_reasons: {
				Row: {
					id: string;
					code: string;
					name: string;
					description: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['waste_reasons']['Row']>;
				Update: Loose<Database['public']['Tables']['waste_reasons']['Row']>;
				Relationships: [];
			};
			stock_counts: {
				Row: {
					id: string;
					code: string;
					warehouse_id: string;
					status: 'open' | 'applied' | 'cancelled';
					counted_by: string | null;
					opened_at: string;
					applied_at: string | null;
					notes: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['stock_counts']['Row']>;
				Update: Loose<Database['public']['Tables']['stock_counts']['Row']>;
				Relationships: [];
			};
			stock_count_lines: {
				Row: {
					id: string;
					stock_count_id: string;
					ingredient_id: string;
					expected_qty: number;
					counted_qty: number;
					notes: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['stock_count_lines']['Row']>;
				Update: Loose<Database['public']['Tables']['stock_count_lines']['Row']>;
				Relationships: [];
			};
			suppliers: {
				Row: {
					id: string;
					name: string;
					contact_name: string | null;
					email: string | null;
					phone: string | null;
					address: string | null;
					tax_id: string | null;
					lead_time_days: number;
					active: boolean;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['suppliers']['Row']>;
				Update: Loose<Database['public']['Tables']['suppliers']['Row']>;
				Relationships: [];
			};
			purchase_orders: {
				Row: {
					id: string;
					code: string;
					supplier_id: string;
					status: 'draft' | 'ordered' | 'partially_received' | 'received' | 'cancelled';
					ordered_at: string | null;
					expected_at: string | null;
					received_at: string | null;
					total: number;
					created_by: string | null;
					notes: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['purchase_orders']['Row']>;
				Update: Loose<Database['public']['Tables']['purchase_orders']['Row']>;
				Relationships: [];
			};
			purchase_order_lines: {
				Row: {
					id: string;
					purchase_order_id: string;
					ingredient_id: string;
					quantity_ordered: number;
					quantity_received: number;
					unit_cost: number;
					line_total: number;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['purchase_order_lines']['Row']>;
				Update: Loose<Database['public']['Tables']['purchase_order_lines']['Row']>;
				Relationships: [];
			};
			customers: {
				Row: {
					id: string;
					name: string;
					kind: 'individual' | 'company';
					email: string | null;
					phone: string | null;
					address: string | null;
					tax_id: string | null;
					notes: string | null;
					deleted_at: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['customers']['Row']>;
				Update: Loose<Database['public']['Tables']['customers']['Row']>;
				Relationships: [];
			};
			orders: {
				Row: {
					id: string;
					code: string;
					customer_id: string;
					status: 'draft' | 'confirmed' | 'in_production' | 'ready' | 'delivered' | 'cancelled';
					channel: 'phone' | 'whatsapp' | 'web' | 'walk_in' | 'other';
					delivery_date: string;
					delivery_slot: string | null;
					delivery_address: string | null;
					notes: string | null;
					subtotal: number;
					tax_total: number;
					total: number;
					paid_total: number;
					delivered_at: string | null;
					cancelled_at: string | null;
					deleted_at: string | null;
					created_by: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['orders']['Row']>;
				Update: Loose<Database['public']['Tables']['orders']['Row']>;
				Relationships: [];
			};
			order_lines: {
				Row: {
					id: string;
					order_id: string;
					/** Convenience link to the catalog; null for one-off lines. */
					product_id: string | null;
					/** What the person wrote on the ticket. The source of truth. */
					description: string;
					quantity: number;
					unit_price: number;
					discount_percent: number;
					line_total: number;
					notes: string | null;
					deleted_at: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['order_lines']['Row']>;
				Update: Loose<Database['public']['Tables']['order_lines']['Row']>;
				Relationships: [];
			};
			payments: {
				Row: {
					id: string;
					order_id: string;
					amount: number;
					method: 'cash' | 'card' | 'transfer' | 'credit';
					paid_at: string;
					reference: string | null;
					recorded_by: string | null;
					deleted_at: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['payments']['Row']>;
				Update: Loose<Database['public']['Tables']['payments']['Row']>;
				Relationships: [];
			};
			recipes: {
				Row: {
					id: string;
					product_id: string;
					name: string;
					version: number;
					yield_quantity: number;
					yield_unit: 'g' | 'kg' | 'ml' | 'l' | 'unit' | 'dozen';
					prep_minutes: number | null;
					instructions: string[] | null;
					is_active: boolean;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['recipes']['Row']>;
				Update: Loose<Database['public']['Tables']['recipes']['Row']>;
				Relationships: [];
			};
			recipe_lines: {
				Row: {
					id: string;
					recipe_id: string;
					ingredient_id: string;
					quantity: number;
					unit: 'g' | 'kg' | 'ml' | 'l' | 'unit' | 'dozen';
					waste_percent: number;
					sort_order: number;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['recipe_lines']['Row']>;
				Update: Loose<Database['public']['Tables']['recipe_lines']['Row']>;
				Relationships: [];
			};
			production_orders: {
				Row: {
					id: string;
					code: string;
					product_id: string;
					recipe_id: string;
					planned_quantity: number;
					produced_quantity: number | null;
					status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
					scheduled_for: string;
					started_at: string | null;
					completed_at: string | null;
					order_id: string | null;
					created_by: string | null;
					notes: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['production_orders']['Row']>;
				Update: Loose<Database['public']['Tables']['production_orders']['Row']>;
				Relationships: [];
			};
			production_steps: {
				Row: {
					id: string;
					production_order_id: string;
					seq: number;
					description: string;
					status: 'pending' | 'in_progress' | 'done' | 'blocked';
					assigned_to: string | null;
					started_at: string | null;
					completed_at: string | null;
					notes: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['production_steps']['Row']>;
				Update: Loose<Database['public']['Tables']['production_steps']['Row']>;
				Relationships: [];
			};
			staff: {
				Row: {
					id: string;
					code: string;
					full_name: string;
					role_id: string | null;
					profile_id: string | null;
					phone: string | null;
					email: string | null;
					hire_date: string;
					termination_date: string | null;
					contract_type: 'permanent' | 'temporary' | 'part_time' | 'apprentice';
					hourly_rate: number | null;
					weekly_hours: number | null;
					active: boolean;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['staff']['Row']>;
				Update: Loose<Database['public']['Tables']['staff']['Row']>;
				Relationships: [];
			};
			work_logs: {
				Row: {
					id: string;
					staff_id: string;
					work_date: string;
					started_at: string | null;
					ended_at: string | null;
					break_minutes: number;
					hours: number | null;
					overtime_hours: number | null;
					status: 'draft' | 'approved' | 'rejected';
					approved_by: string | null;
					approved_at: string | null;
					notes: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['work_logs']['Row']>;
				Update: Loose<Database['public']['Tables']['work_logs']['Row']>;
				Relationships: [];
			};
			absences: {
				Row: {
					id: string;
					staff_id: string;
					date: string;
					end_date: string | null;
					type: 'sick' | 'vacation' | 'unpaid' | 'training' | 'other';
					reason: string | null;
					approved_by: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['absences']['Row']>;
				Update: Loose<Database['public']['Tables']['absences']['Row']>;
				Relationships: [];
			};
			payroll_periods: {
				Row: {
					id: string;
					code: string;
					start_date: string;
					end_date: string;
					status: 'open' | 'closed' | 'paid';
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['payroll_periods']['Row']>;
				Update: Loose<Database['public']['Tables']['payroll_periods']['Row']>;
				Relationships: [];
			};
			payroll_lines: {
				Row: {
					id: string;
					payroll_period_id: string;
					staff_id: string;
					hours: number;
					overtime_hours: number;
					gross_amount: number;
					notes: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['payroll_lines']['Row']>;
				Update: Loose<Database['public']['Tables']['payroll_lines']['Row']>;
				Relationships: [];
			};
			audit_log: {
				Row: {
					id: string;
					actor_id: string | null;
					entity_type: string;
					entity_id: string;
					action: 'insert' | 'update' | 'delete';
					old_data: Json | null;
					new_data: Json | null;
					created_at: string;
				};
				Insert: Loose<Database['public']['Tables']['audit_log']['Row']>;
				Update: Loose<Database['public']['Tables']['audit_log']['Row']>;
				Relationships: [];
			};
			app_settings: {
				Row: {
					key: string;
					value: Json;
					description: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['app_settings']['Row']>;
				Update: Loose<Database['public']['Tables']['app_settings']['Row']>;
				Relationships: [];
			};
			expenses: {
				Row: {
					id: string;
					supplier_name: string;
					amount: number;
					purchased_at: string;
					created_by: string | null;
					deleted_at: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['expenses']['Row']>;
				Update: Loose<Database['public']['Tables']['expenses']['Row']>;
				Relationships: [];
			};
			invoices: {
				Row: {
					id: string;
					number: string | null;
					status: 'draft' | 'issued';
					order_id: string | null;
					customer_id: string | null;
					customer_name: string;
					customer_tax_id: string;
					customer_address: string;
					issued_at: string;
					shipping: number;
					vat_rate: number;
					deleted_at: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['invoices']['Row']>;
				Update: Loose<Database['public']['Tables']['invoices']['Row']>;
				Relationships: [];
			};
			invoice_lines: {
				Row: {
					id: string;
					invoice_id: string;
					delivery_note: string;
					line_date: string | null;
					description: string;
					quantity: number;
					unit_price: number;
					sort_order: number;
					deleted_at: string | null;
					created_at: string;
					updated_at: string;
				};
				Insert: Loose<Database['public']['Tables']['invoice_lines']['Row']>;
				Update: Loose<Database['public']['Tables']['invoice_lines']['Row']>;
				Relationships: [];
			};
		};
		Views: Record<string, never>;
		Functions: {
			has_permission: {
				Args: { required_permission: string };
				Returns: boolean;
			};
			current_profile_id: {
				Args: Record<string, never>;
				Returns: string | null;
			};
			next_code: {
				Args: { sequence_name: string; prefix: string };
				Returns: string;
			};
			update_order_details: {
				Args: {
					p_order_id: string;
					p_customer_id: string;
					p_channel: 'phone' | 'whatsapp' | 'web' | 'walk_in' | 'other';
					p_delivery_date: string;
					p_delivery_slot: string;
					p_delivery_address: string;
					p_notes: string;
					p_lines: unknown;
				};
				Returns: undefined;
			};
		};
		Enums: Record<string, never>;
		CompositeTypes: Record<string, never>;
	};
};

export type Tables<T extends keyof Database['public']['Tables']> =
	Database['public']['Tables'][T]['Row'];
