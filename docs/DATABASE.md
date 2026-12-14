# قاعدة البيانات — طاولة

> مولَّد آلياً من مخطط قاعدة البيانات الحقيقية بالأمر `npm run docs`.

## accounts (22 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| code | text | نعم |
| name | text | نعم |
| kind | text | نعم |
| parent_code | text |  |
| is_cash | boolean | نعم |
| is_contra | boolean | نعم |
| active | boolean | نعم |
| created_at | timestamp with time zone | نعم |

## addresses (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| customer_id | integer | نعم |
| label | text |  |
| line1 | text | نعم |
| line2 | text |  |
| area | text |  |
| city | text |  |
| notes | text |  |
| lat | numeric |  |
| lng | numeric |  |
| is_default | boolean | نعم |
| created_at | timestamp with time zone | نعم |

## allergens (8 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| name | text | نعم |
| icon | text |  |

## api_events (947 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | bigint | نعم |
| path | text | نعم |
| method | text | نعم |
| status | integer | نعم |
| ms | integer | نعم |
| created_at | timestamp with time zone | نعم |

## attendance (6 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| employee_id | integer | نعم |
| check_in | timestamp with time zone |  |
| check_out | timestamp with time zone |  |
| method | text | نعم |
| minutes_late | integer | نعم |
| note | text |  |
| created_at | timestamp with time zone | نعم |
| work_date | date |  |
| break_minutes | integer | نعم |
| overtime_minutes | integer | نعم |
| scheduled_start | timestamp with time zone |  |
| scheduled_end | timestamp with time zone |  |
| day_status | text | نعم |

## attendance_breaks (1 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| attendance_id | integer | نعم |
| employee_id | integer | نعم |
| started_at | timestamp with time zone | نعم |
| ended_at | timestamp with time zone |  |
| minutes | integer |  |
| reason | text |  |
| created_at | timestamp with time zone | نعم |

## audit_logs (434 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | bigint | نعم |
| org_id | integer |  |
| actor_user_id | integer |  |
| actor_kind | text | نعم |
| action | text | نعم |
| entity | text |  |
| entity_id | text |  |
| ip | text |  |
| user_agent | text |  |
| meta | jsonb |  |
| created_at | timestamp with time zone | نعم |

## banners (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| title | text | نعم |
| subtitle | text |  |
| image_url | text |  |
| link_url | text |  |
| position | text | نعم |
| active | boolean | نعم |
| starts_at | timestamp with time zone |  |
| ends_at | timestamp with time zone |  |
| sort | integer | نعم |
| created_at | timestamp with time zone | نعم |
| deleted_at | timestamp with time zone |  |

## branch_hours (7 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| branch_id | integer | نعم |
| dow | integer | نعم |
| opens | time without time zone |  |
| closes | time without time zone |  |
| closed | boolean | نعم |

## branch_menu_items (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| branch_id | integer | نعم |
| item_id | integer | نعم |
| available | boolean | نعم |
| price_override | numeric |  |
| updated_at | timestamp with time zone | نعم |

## branch_stock (21 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| branch_id | integer | نعم |
| ingredient_id | integer | نعم |
| qty | numeric | نعم |
| updated_at | timestamp with time zone | نعم |

## branches (2 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| org_id | integer | نعم |
| name | text | نعم |
| code | text | نعم |
| phone | text |  |
| address | text |  |
| city | text |  |
| timezone | text | نعم |
| tax_rate | numeric | نعم |
| service_rate | numeric | نعم |
| active | boolean | نعم |
| created_at | timestamp with time zone | نعم |
| updated_at | timestamp with time zone | نعم |
| deleted_at | timestamp with time zone |  |

## business_summaries (8 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| day | date | نعم |
| text | text | نعم |
| data | jsonb | نعم |
| created_at | timestamp with time zone | نعم |

## campaign_sends (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| campaign_id | integer | نعم |
| customer_id | integer |  |
| channel | text | نعم |
| destination | text |  |
| status | text | نعم |
| error | text |  |
| created_at | timestamp with time zone | نعم |

## campaigns (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| org_id | integer |  |
| name | text | نعم |
| channel | text | نعم |
| audience | text |  |
| message | text |  |
| scheduled_at | timestamp with time zone |  |
| sent_at | timestamp with time zone |  |
| status | text | نعم |
| created_at | timestamp with time zone | نعم |
| audience_key | text |  |
| recipients | integer | نعم |
| created_by | integer |  |
| note | text |  |
| coupon_id | integer |  |
| promotion_id | integer |  |
| scheduled_for | timestamp with time zone |  |

## cash_shifts (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| branch_id | integer |  |
| opened_by | integer |  |
| opened_at | timestamp with time zone | نعم |
| opening_float | numeric | نعم |
| closed_at | timestamp with time zone |  |
| closed_by | integer |  |
| counted_cash | numeric |  |
| expected_cash | numeric |  |
| difference | numeric |  |
| notes | text |  |

## categories (5 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| name | text | نعم |
| sort | integer | نعم |
| created_at | timestamp with time zone | نعم |
| org_id | integer |  |
| station | text |  |

## combo_items (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| menu_item_id | integer | نعم |
| component_item_id | integer | نعم |
| qty | numeric | نعم |

## coupon_redemptions (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| coupon_id | integer | نعم |
| order_id | integer |  |
| customer_id | integer |  |
| customer_phone | text |  |
| amount | numeric | نعم |
| created_at | timestamp with time zone | نعم |

## coupons (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| org_id | integer |  |
| code | text | نعم |
| kind | text | نعم |
| value | numeric | نعم |
| min_order | numeric | نعم |
| max_uses | integer |  |
| used_count | integer | نعم |
| starts_at | timestamp with time zone |  |
| ends_at | timestamp with time zone |  |
| active | boolean | نعم |
| created_at | timestamp with time zone | نعم |
| per_customer | integer | نعم |
| source | text |  |
| description | text |  |
| created_by | integer |  |
| deleted_at | timestamp with time zone |  |

## customer_favorites (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| customer_id | integer | نعم |
| item_id | integer | نعم |
| created_at | timestamp with time zone | نعم |

## customer_sessions (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| customer_id | integer | نعم |
| token_hash | text | نعم |
| user_agent | text |  |
| ip | text |  |
| created_at | timestamp with time zone | نعم |
| last_seen_at | timestamp with time zone | نعم |
| revoked_at | timestamp with time zone |  |
| expires_at | timestamp with time zone | نعم |

## customers (16 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| org_id | integer |  |
| name | text | نعم |
| phone | text |  |
| email | text |  |
| birthday | date |  |
| notes | text |  |
| tags | ARRAY | نعم |
| accepts_marketing | boolean | نعم |
| password_hash | text |  |
| created_at | timestamp with time zone | نعم |
| updated_at | timestamp with time zone | نعم |
| deleted_at | timestamp with time zone |  |
| preferences | jsonb | نعم |
| avatar_url | text |  |
| email_verified_at | timestamp with time zone |  |
| last_login_at | timestamp with time zone |  |

## daily_closings (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| branch_id | integer |  |
| business_date | date | نعم |
| opening_float | numeric | نعم |
| cash_sales | numeric | نعم |
| card_sales | numeric | نعم |
| wallet_sales | numeric | نعم |
| cash_refunds | numeric | نعم |
| cash_out | numeric | نعم |
| expected_cash | numeric | نعم |
| counted_cash | numeric | نعم |
| difference | numeric | نعم |
| orders_count | integer | نعم |
| notes | text |  |
| closed_by | integer |  |
| closed_at | timestamp with time zone | نعم |
| journal_entry_id | integer |  |

## deliveries (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| order_id | integer | نعم |
| driver_id | integer |  |
| zone_id | integer |  |
| address_id | integer |  |
| status | text | نعم |
| fee | numeric | نعم |
| assigned_at | timestamp with time zone |  |
| picked_up_at | timestamp with time zone |  |
| delivered_at | timestamp with time zone |  |
| created_at | timestamp with time zone | نعم |
| estimated_at | timestamp with time zone |  |
| failed_reason | text |  |
| proof_note | text |  |
| updated_at | timestamp with time zone | نعم |

## delivery_reviews (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| customer_id | integer | نعم |
| order_id | integer | نعم |
| rating | integer | نعم |
| comment | text |  |
| created_at | timestamp with time zone | نعم |

## delivery_zones (3 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| branch_id | integer |  |
| name | text | نعم |
| fee | numeric | نعم |
| min_order | numeric | نعم |
| eta_min | integer |  |
| active | boolean | نعم |
| fee_per_km | numeric | نعم |
| free_over | numeric |  |

## dining_tables (12 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| label | text | نعم |
| zone | text | نعم |
| seats | integer | نعم |
| status | text | نعم |
| branch_id | integer |  |
| waiter_id | integer |  |
| status_changed_at | timestamp with time zone |  |

## dish_reviews (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| customer_id | integer | نعم |
| item_id | integer | نعم |
| order_id | integer |  |
| rating | integer | نعم |
| comment | text |  |
| created_at | timestamp with time zone | نعم |

## drivers (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| branch_id | integer |  |
| name | text | نعم |
| phone | text | نعم |
| vehicle | text |  |
| status | text | نعم |
| active | boolean | نعم |
| created_at | timestamp with time zone | نعم |
| user_id | integer |  |
| pay_per_delivery | numeric | نعم |

## employee_documents (1 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| employee_id | integer | نعم |
| title | text | نعم |
| kind | text |  |
| reference | text |  |
| issued_on | date |  |
| expires_on | date |  |
| note | text |  |
| created_at | timestamp with time zone | نعم |

## employee_evaluations (1 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| employee_id | integer | نعم |
| period_start | date |  |
| period_end | date |  |
| rating | integer | نعم |
| strengths | text |  |
| improvements | text |  |
| reviewer_id | integer |  |
| created_at | timestamp with time zone | نعم |

## employee_shifts (42 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| employee_id | integer | نعم |
| shift_id | integer |  |
| work_date | date | نعم |
| starts_at | timestamp with time zone |  |
| ends_at | timestamp with time zone |  |
| status | text | نعم |
| created_at | timestamp with time zone | نعم |
| note | text |  |
| created_by | integer |  |

## employees (5 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| user_id | integer |  |
| branch_id | integer | نعم |
| position | text |  |
| hire_date | date |  |
| salary | numeric |  |
| salary_period | text | نعم |
| national_id | text |  |
| emergency_phone | text |  |
| active | boolean | نعم |
| created_at | timestamp with time zone | نعم |
| updated_at | timestamp with time zone | نعم |
| deleted_at | timestamp with time zone |  |
| full_name | text |  |
| phone | text |  |
| address | text |  |
| department | text |  |
| status | text | نعم |
| emergency_name | text |  |
| notes | text |  |

## expense_categories (7 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| name | text | نعم |
| account_code | text |  |
| active | boolean | نعم |
| created_at | timestamp with time zone | نعم |

## expenses (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| branch_id | integer |  |
| category | text | نعم |
| amount | numeric | نعم |
| note | text |  |
| spent_at | date | نعم |
| created_by | integer |  |
| created_at | timestamp with time zone | نعم |
| account_code | text |  |
| method | text | نعم |
| supplier_id | integer |  |
| journal_entry_id | integer |  |

## feature_flags (4 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| key | text | نعم |
| enabled | boolean | نعم |
| description | text |  |
| updated_at | timestamp with time zone | نعم |

## financial_transactions (27 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| branch_id | integer |  |
| kind | text | نعم |
| ref_type | text |  |
| ref_id | integer |  |
| amount | numeric | نعم |
| direction | text | نعم |
| description | text |  |
| occurred_at | timestamp with time zone | نعم |
| created_at | timestamp with time zone | نعم |

## gift_card_transactions (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| gift_card_id | integer | نعم |
| order_id | integer |  |
| amount | numeric | نعم |
| created_by | integer |  |
| created_at | timestamp with time zone | نعم |

## gift_cards (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| code | text | نعم |
| initial_amount | numeric | نعم |
| balance | numeric | نعم |
| status | text | نعم |
| customer_id | integer |  |
| note | text |  |
| expires_at | timestamp with time zone |  |
| created_by | integer |  |
| created_at | timestamp with time zone | نعم |

## holidays (4 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| name | text | نعم |
| holiday_date | date | نعم |
| kind | text | نعم |
| branch_id | integer |  |
| paid | boolean | نعم |
| created_at | timestamp with time zone | نعم |

## hr_settings (1 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| grace_minutes | integer | نعم |
| overtime_grace_minutes | integer | نعم |
| updated_at | timestamp with time zone | نعم |

## ingredients (20 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| name | text | نعم |
| unit | text | نعم |
| qty | numeric | نعم |
| low_threshold | numeric | نعم |
| cost_per_unit | numeric | نعم |
| updated_at | timestamp with time zone | نعم |
| max_qty | numeric |  |
| kind | text | نعم |

## inventory_batches (23 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| ingredient_id | integer | نعم |
| batch_no | text |  |
| qty | numeric | نعم |
| unit_cost | numeric | نعم |
| received_at | timestamp with time zone | نعم |
| expires_on | date |  |
| created_at | timestamp with time zone | نعم |
| remaining | numeric |  |

## inventory_items (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| org_id | integer |  |
| branch_id | integer |  |
| name | text | نعم |
| kind | text | نعم |
| unit | text | نعم |
| qty | numeric | نعم |
| min_qty | numeric | نعم |
| max_qty | numeric |  |
| cost_per_unit | numeric | نعم |
| expires_on | date |  |
| active | boolean | نعم |
| created_at | timestamp with time zone | نعم |
| updated_at | timestamp with time zone | نعم |
| deleted_at | timestamp with time zone |  |

## journal_entries (128 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| code | text |  |
| entry_date | date | نعم |
| memo | text |  |
| source | text | نعم |
| ref_type | text |  |
| ref_id | integer |  |
| created_by | integer |  |
| created_at | timestamp with time zone | نعم |

## journal_lines (639 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| entry_id | integer | نعم |
| account_code | text | نعم |
| debit | numeric | نعم |
| credit | numeric | نعم |
| description | text |  |

## leave_requests (1 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| employee_id | integer | نعم |
| kind | text | نعم |
| from_date | date | نعم |
| to_date | date | نعم |
| days | integer |  |
| reason | text |  |
| status | text | نعم |
| decided_by | integer |  |
| decided_at | timestamp with time zone |  |
| decision_note | text |  |
| created_at | timestamp with time zone | نعم |

## login_attempts (258 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | bigint | نعم |
| ip | text |  |
| ok | boolean | نعم |
| created_at | timestamp with time zone | نعم |

## loyalty_accounts (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| customer_id | integer | نعم |
| points | integer | نعم |
| tier | text | نعم |
| joined_at | timestamp with time zone | نعم |
| lifetime_points | integer | نعم |
| referral_code | text |  |
| referred_by | integer |  |
| birthday_year | integer |  |
| updated_at | timestamp with time zone | نعم |

## loyalty_tiers (4 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| key | text | نعم |
| name_ar | text | نعم |
| min_points | integer | نعم |
| earn_per_egp | numeric | نعم |
| redeem_rate | numeric | نعم |
| benefits | text |  |
| sort | integer | نعم |

## loyalty_transactions (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| account_id | integer | نعم |
| delta | integer | نعم |
| reason | text |  |
| order_id | integer |  |
| created_at | timestamp with time zone | نعم |
| kind | text | نعم |
| note | text |  |
| expires_at | timestamp with time zone |  |
| created_by | integer |  |
| balance_after | integer |  |
| expired_at | timestamp with time zone |  |

## menu_items (22 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| category_id | integer |  |
| name | text | نعم |
| description | text |  |
| price | numeric | نعم |
| active | boolean | نعم |
| sort | integer | نعم |
| created_at | timestamp with time zone | نعم |
| sku | text |  |
| cost | numeric | نعم |
| image_url | text |  |
| prep_minutes | integer | نعم |
| deleted_at | timestamp with time zone |  |
| is_combo | boolean | نعم |
| dietary_tags | ARRAY | نعم |
| ingredients | text |  |
| calories | integer |  |
| protein | numeric |  |
| carbs | numeric |  |
| fat | numeric |  |
| is_featured | boolean | نعم |
| is_seasonal | boolean | نعم |
| chef_pick | boolean | نعم |
| sold_out | boolean | نعم |

## modifier_groups (4 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| org_id | integer |  |
| name | text | نعم |
| min_select | integer | نعم |
| max_select | integer | نعم |
| required | boolean | نعم |

## modifiers (12 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| group_id | integer | نعم |
| name | text | نعم |
| price_delta | numeric | نعم |
| active | boolean | نعم |

## newsletter_subscribers (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| email | text | نعم |
| active | boolean | نعم |
| created_at | timestamp with time zone | نعم |

## notifications (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| user_id | integer |  |
| customer_id | integer |  |
| kind | text | نعم |
| title | text | نعم |
| body | text |  |
| channel | text | نعم |
| read_at | timestamp with time zone |  |
| created_at | timestamp with time zone | نعم |
| staff_id | integer |  |
| branch_id | integer |  |
| link | text |  |
| dedupe_key | text |  |

## order_items (253 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| order_id | integer | نعم |
| item_id | integer |  |
| name | text | نعم |
| price | numeric | نعم |
| qty | integer | نعم |
| notes | text |  |
| status | text | نعم |
| station | text |  |
| started_at | timestamp with time zone |  |
| ready_at | timestamp with time zone |  |
| is_combo | boolean | نعم |
| options | jsonb |  |
| variant_name | text |  |

## order_status_history (4 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | bigint | نعم |
| order_id | integer | نعم |
| from_status | text |  |
| to_status | text | نعم |
| changed_by | integer |  |
| note | text |  |
| created_at | timestamp with time zone | نعم |

## orders (109 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| code | text |  |
| type | text | نعم |
| table_id | integer |  |
| status | text | نعم |
| subtotal | numeric | نعم |
| discount | numeric | نعم |
| service | numeric | نعم |
| tax | numeric | نعم |
| total | numeric | نعم |
| payment_method | text |  |
| paid_at | timestamp with time zone |  |
| customer_name | text |  |
| customer_phone | text |  |
| notes | text |  |
| staff_id | integer |  |
| created_at | timestamp with time zone | نعم |
| branch_id | integer |  |
| customer_id | integer |  |
| scheduled_for | timestamp with time zone |  |
| delivery_address | text |  |
| delivery_fee | numeric | نعم |
| coupon_id | integer |  |
| deleted_at | timestamp with time zone |  |
| source | text | نعم |
| source_ip | text |  |
| kitchen_priority | smallint | نعم |
| kitchen_started_at | timestamp with time zone |  |
| kitchen_ready_at | timestamp with time zone |  |
| kitchen_notes | text |  |
| points_redeemed | integer | نعم |
| points_discount | numeric | نعم |
| gift_card_id | integer |  |
| gift_card_amount | numeric | نعم |
| points_earned | integer | نعم |
| promotion_id | integer |  |
| promotion_discount | numeric | نعم |
| amount_paid | numeric | نعم |

## orgs (1 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| name | text | نعم |
| slug | text | نعم |
| currency | text | نعم |
| timezone | text | نعم |
| locale | text | نعم |
| logo_url | text |  |
| created_at | timestamp with time zone | نعم |
| updated_at | timestamp with time zone | نعم |
| deleted_at | timestamp with time zone |  |

## payments (99 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| order_id | integer | نعم |
| method | text | نعم |
| amount | numeric | نعم |
| status | text | نعم |
| reference | text |  |
| provider | text |  |
| created_by | integer |  |
| created_at | timestamp with time zone | نعم |

## payroll_adjustments (3 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| run_id | integer | نعم |
| employee_id | integer | نعم |
| kind | text | نعم |
| label | text | نعم |
| amount | numeric | نعم |
| created_by | integer |  |
| created_at | timestamp with time zone | نعم |

## payroll_items (10 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| run_id | integer | نعم |
| employee_id | integer | نعم |
| gross | numeric | نعم |
| deductions | numeric | نعم |
| net | numeric | نعم |
| note | text |  |
| base | numeric |  |
| overtime_pay | numeric |  |
| overtime_minutes | integer |  |
| absence_deduction | numeric |  |
| bonus | numeric |  |
| other_deduction | numeric |  |
| days_present | numeric |  |
| days_absent | numeric |  |
| days_leave | numeric |  |
| hours | numeric |  |

## payroll_runs (2 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| branch_id | integer | نعم |
| period_start | date | نعم |
| period_end | date | نعم |
| status | text | نعم |
| created_by | integer |  |
| created_at | timestamp with time zone | نعم |
| note | text |  |
| approved_by | integer |  |
| approved_at | timestamp with time zone |  |
| total_gross | numeric |  |
| total_deductions | numeric |  |
| total_net | numeric |  |

## permissions (14 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| key | text | نعم |
| description | text |  |

## plans (3 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| key | text | نعم |
| name | text | نعم |
| price_monthly | numeric | نعم |
| max_branches | integer | نعم |
| max_users | integer | نعم |
| features | jsonb | نعم |
| active | boolean | نعم |
| created_at | timestamp with time zone | نعم |

## product_allergens (18 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| product_id | integer | نعم |
| allergen_id | integer | نعم |

## product_modifier_groups (21 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| product_id | integer | نعم |
| group_id | integer | نعم |

## product_variants (13 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| product_id | integer | نعم |
| name | text | نعم |
| price_delta | numeric | نعم |
| sku | text |  |
| active | boolean | نعم |

## promotion_uses (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| promotion_id | integer | نعم |
| order_id | integer |  |
| amount | numeric | نعم |
| created_at | timestamp with time zone | نعم |

## promotions (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| name | text | نعم |
| kind | text | نعم |
| scope | text | نعم |
| target_item_id | integer |  |
| target_category_id | integer |  |
| value | numeric | نعم |
| buy_qty | integer | نعم |
| get_qty | integer | نعم |
| min_order | numeric | نعم |
| days | ARRAY |  |
| start_time | time without time zone |  |
| end_time | time without time zone |  |
| starts_at | timestamp with time zone |  |
| ends_at | timestamp with time zone |  |
| active | boolean | نعم |
| priority | integer | نعم |
| stackable | boolean | نعم |
| note | text |  |
| created_by | integer |  |
| created_at | timestamp with time zone | نعم |
| deleted_at | timestamp with time zone |  |

## purchase_items (3 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| purchase_order_id | integer | نعم |
| ingredient_id | integer | نعم |
| qty | numeric | نعم |
| received_qty | numeric | نعم |
| unit_cost | numeric | نعم |

## purchase_orders (2 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| branch_id | integer | نعم |
| supplier_id | integer | نعم |
| code | text | نعم |
| status | text | نعم |
| ordered_at | timestamp with time zone |  |
| expected_at | date |  |
| total | numeric | نعم |
| note | text |  |
| created_by | integer |  |
| created_at | timestamp with time zone | نعم |
| updated_at | timestamp with time zone | نعم |
| delivery_status | text | نعم |
| received_at | timestamp with time zone |  |
| delivery_note | text |  |

## purchase_request_items (3 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| request_id | integer | نعم |
| ingredient_id | integer | نعم |
| qty | numeric | نعم |
| unit_cost | numeric | نعم |

## purchase_requests (2 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| code | text | نعم |
| branch_id | integer |  |
| supplier_id | integer |  |
| status | text | نعم |
| total | numeric | نعم |
| note | text |  |
| requested_by | integer |  |
| decided_by | integer |  |
| decided_at | timestamp with time zone |  |
| decision_note | text |  |
| purchase_order_id | integer |  |
| created_at | timestamp with time zone | نعم |

## realtime_events (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | bigint | نعم |
| branch_id | integer |  |
| topic | text | نعم |
| payload | jsonb | نعم |
| created_at | timestamp with time zone | نعم |

## recipe_lines (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| product_id | integer | نعم |
| inventory_item_id | integer | نعم |
| qty | numeric | نعم |
| unit | text |  |
| waste_pct | numeric | نعم |
| version | integer | نعم |

## recipe_versions (2 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| item_id | integer | نعم |
| version | integer | نعم |
| lines | jsonb | نعم |
| cost | numeric | نعم |
| created_by | integer |  |
| created_at | timestamp with time zone | نعم |

## recipes (42 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| item_id | integer | نعم |
| ingredient_id | integer | نعم |
| qty | numeric | نعم |

## refunds (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| payment_id | integer |  |
| order_id | integer |  |
| amount | numeric | نعم |
| reason | text |  |
| status | text | نعم |
| created_by | integer |  |
| created_at | timestamp with time zone | نعم |
| method | text |  |
| journal_entry_id | integer |  |

## reservation_events (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| reservation_id | integer | نعم |
| from_status | text |  |
| to_status | text |  |
| actor_user_id | integer |  |
| note | text |  |
| created_at | timestamp with time zone | نعم |

## reservations (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| branch_id | integer | نعم |
| customer_id | integer |  |
| name | text | نعم |
| phone | text | نعم |
| party_size | integer | نعم |
| reserved_at | timestamp with time zone | نعم |
| duration_min | integer | نعم |
| table_id | integer |  |
| status | text | نعم |
| notes | text |  |
| source | text | نعم |
| created_at | timestamp with time zone | نعم |
| updated_at | timestamp with time zone | نعم |
| code | text |  |
| ends_at | timestamp with time zone | نعم |
| vip | boolean | نعم |
| deposit | numeric | نعم |
| deposit_paid | boolean | نعم |
| zone_pref | text |  |
| reminder_at | timestamp with time zone |  |
| seated_at | timestamp with time zone |  |
| cancelled_reason | text |  |

## reviews (4 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| branch_id | integer |  |
| order_id | integer |  |
| customer_id | integer |  |
| rating | integer | نعم |
| comment | text |  |
| published | boolean | نعم |
| created_at | timestamp with time zone | نعم |
| reply | text |  |
| replied_at | timestamp with time zone |  |

## role_permission_overrides (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| role | text | نعم |
| permission | text | نعم |
| allowed | boolean | نعم |

## role_permissions (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| role_id | integer | نعم |
| permission_id | integer | نعم |

## roles (7 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| org_id | integer |  |
| key | text | نعم |
| name | text | نعم |
| description | text |  |
| is_system | boolean | نعم |
| created_at | timestamp with time zone | نعم |

## service_requests (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| table_id | integer |  |
| kind | text | نعم |
| note | text |  |
| status | text | نعم |
| raised_by | integer |  |
| acked_by | integer |  |
| acked_at | timestamp with time zone |  |
| done_at | timestamp with time zone |  |
| created_at | timestamp with time zone | نعم |

## sessions (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| user_id | integer | نعم |
| token_hash | text | نعم |
| user_agent | text |  |
| ip | text |  |
| created_at | timestamp with time zone | نعم |
| last_seen_at | timestamp with time zone | نعم |
| revoked_at | timestamp with time zone |  |
| expires_at | timestamp with time zone | نعم |

## settings (26 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| key | text | نعم |
| value | text |  |

## shift_swaps (1 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| employee_shift_id | integer | نعم |
| from_employee_id | integer | نعم |
| to_employee_id | integer | نعم |
| work_date | date | نعم |
| status | text | نعم |
| note | text |  |
| decided_by | integer |  |
| decided_at | timestamp with time zone |  |
| created_at | timestamp with time zone | نعم |

## shifts (2 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| branch_id | integer | نعم |
| name | text | نعم |
| starts_at | time without time zone | نعم |
| ends_at | time without time zone | نعم |
| created_at | timestamp with time zone | نعم |

## site_articles (4 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| slug | text | نعم |
| title | text | نعم |
| kind | text | نعم |
| excerpt | text |  |
| body | text |  |
| image_url | text |  |
| published_at | timestamp with time zone | نعم |
| active | boolean | نعم |
| created_at | timestamp with time zone | نعم |

## site_chefs (3 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| name | text | نعم |
| role | text |  |
| bio | text |  |
| image_url | text |  |
| sort | integer | نعم |
| active | boolean | نعم |
| created_at | timestamp with time zone | نعم |

## site_gallery (8 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| title | text |  |
| kind | text | نعم |
| image_url | text | نعم |
| caption | text |  |
| sort | integer | نعم |
| active | boolean | نعم |
| created_at | timestamp with time zone | نعم |

## site_messages (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| name | text | نعم |
| phone | text |  |
| email | text |  |
| subject | text |  |
| body | text | نعم |
| handled | boolean | نعم |
| created_at | timestamp with time zone | نعم |

## staff (4 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| name | text | نعم |
| role | text | نعم |
| pin | text |  |
| active | boolean | نعم |
| created_at | timestamp with time zone | نعم |
| user_id | integer |  |
| pin_hash | text |  |
| last_login_at | timestamp with time zone |  |

## staff_tasks (3 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| employee_id | integer | نعم |
| title | text | نعم |
| description | text |  |
| due_date | date |  |
| priority | text | نعم |
| status | text | نعم |
| completed_at | timestamp with time zone |  |
| assigned_by | integer |  |
| created_at | timestamp with time zone | نعم |

## stock_movements (118 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| ingredient_id | integer | نعم |
| delta | numeric | نعم |
| reason | text | نعم |
| order_id | integer |  |
| created_at | timestamp with time zone | نعم |

## stock_transfer_items (2 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| transfer_id | integer | نعم |
| ingredient_id | integer | نعم |
| qty | numeric | نعم |

## stock_transfers (2 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| code | text | نعم |
| from_branch_id | integer | نعم |
| to_branch_id | integer | نعم |
| status | text | نعم |
| note | text |  |
| created_by | integer |  |
| created_at | timestamp with time zone | نعم |
| received_at | timestamp with time zone |  |
| received_by | integer |  |

## subscriptions (1 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| org_id | integer | نعم |
| plan_id | integer |  |
| status | text | نعم |
| started_at | date | نعم |
| renews_at | date |  |
| note | text |  |
| created_at | timestamp with time zone | نعم |

## supplier_invoices (2 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| supplier_id | integer | نعم |
| purchase_order_id | integer |  |
| number | text | نعم |
| issued_on | date | نعم |
| due_on | date |  |
| total | numeric | نعم |
| status | text | نعم |
| note | text |  |
| created_by | integer |  |
| created_at | timestamp with time zone | نعم |

## supplier_payments (4 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| invoice_id | integer | نعم |
| amount | numeric | نعم |
| method | text | نعم |
| paid_on | date | نعم |
| reference | text |  |
| paid_by | integer |  |
| created_at | timestamp with time zone | نعم |

## supplier_products (1 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| supplier_id | integer | نعم |
| ingredient_id | integer | نعم |
| unit | text |  |
| unit_cost | numeric | نعم |
| min_order | numeric | نعم |
| is_preferred | boolean | نعم |
| updated_at | timestamp with time zone | نعم |

## suppliers (1 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| org_id | integer |  |
| name | text | نعم |
| contact_name | text |  |
| phone | text |  |
| email | text |  |
| address | text |  |
| payment_terms | text |  |
| rating | integer |  |
| active | boolean | نعم |
| created_at | timestamp with time zone | نعم |
| deleted_at | timestamp with time zone |  |
| category | text |  |
| lead_time_days | integer |  |

## support_tickets (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| customer_id | integer |  |
| order_id | integer |  |
| subject | text | نعم |
| status | text | نعم |
| priority | text | نعم |
| assigned_to | integer |  |
| created_at | timestamp with time zone | نعم |
| updated_at | timestamp with time zone | نعم |
| category | text | نعم |
| resolved_at | timestamp with time zone |  |

## system_settings (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| org_id | integer |  |
| branch_id | integer |  |
| key | text | نعم |
| value | jsonb | نعم |
| updated_at | timestamp with time zone | نعم |

## system_snapshots (1 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| kind | text | نعم |
| taken_at | timestamp with time zone | نعم |
| note | text |  |
| payload | jsonb | نعم |

## ticket_messages (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| ticket_id | integer | نعم |
| author_kind | text | نعم |
| author_id | integer |  |
| body | text | نعم |
| created_at | timestamp with time zone | نعم |

## user_roles (0 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| user_id | integer | نعم |
| role_id | integer | نعم |
| branch_id | integer | نعم |

## users (4 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| org_id | integer |  |
| branch_id | integer |  |
| name | text | نعم |
| email | text |  |
| phone | text |  |
| password_hash | text |  |
| pin_hash | text |  |
| role | text | نعم |
| status | text | نعم |
| email_verified_at | timestamp with time zone |  |
| mfa_secret | text |  |
| mfa_enabled | boolean | نعم |
| failed_attempts | integer | نعم |
| locked_until | timestamp with time zone |  |
| last_login_at | timestamp with time zone |  |
| created_at | timestamp with time zone | نعم |
| updated_at | timestamp with time zone | نعم |
| deleted_at | timestamp with time zone |  |

## waste_logs (2 صف)

| العمود | النوع | إلزامي |
| --- | --- | --- |
| id | integer | نعم |
| branch_id | integer |  |
| ingredient_id | integer |  |
| qty | numeric | نعم |
| reason | text |  |
| cost | numeric | نعم |
| note | text |  |
| logged_by | integer |  |
| created_at | timestamp with time zone | نعم |
