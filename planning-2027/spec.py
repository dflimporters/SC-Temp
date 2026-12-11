"""Shared definition of the 2027 planning workbook.

Both build_template.py (creates the Excel file managers fill in) and
build_deck.py (reads the filled files and creates the PowerPoint) import this,
so the two can never drift apart.

Column tuple:  (key, header, width, kind, number_format, formula, dropdown)
  kind     "in" = manager types it, "calc" = formula, do not touch
  formula  uses {other_key} placeholders, replaced with that column's cell ref
"""

HEADER_ROW = 4
FIRST_ROW = 5
LAST_ROW = 24          # 20 entries per tab

PCT = "0.0%"
USD = "$#,##0"
USD2 = "$#,##0.00"
NUM = "#,##0"
DATE = "dd-mmm-yy"

REASONS = ["Price", "Service / stock-outs", "Lost to competitor", "Customer closed / sold",
           "Moved to another distributor", "Credit / terms", "Unknown - needs investigation"]
LIKELIHOOD = ["High", "Medium", "Low"]
CAUSES = ["Supplier late / short-shipped", "Forecast too low", "Order placed too late",
          "Lead time too long", "Freight / port delay", "Quality hold", "Other"]
MARKET = ["Yes", "Partial", "No"]
EXITS = ["Sell through - no reorder", "Clearance / promo", "Return to supplier",
         "Delist now - write off", "Transfer / other channel"]
NOTIFIED = ["Yes", "Planned", "No"]

CATEGORY_FIELDS = [  # (label, key, number_format, guidance)
    ("Category", "category", None, "e.g. Dairy, Frozen, Dry Grocery"),
    ("Category manager", "manager", None, "Your name"),
]

JAN_NOTE = dict(
    label="Reminder: supplier increases for January",
    items=["Ecocup – 5%", "Ecobox – 5%", "Termopac CPs – 8%", "Plastic 9\" & 6\" plates – 8%",
           "Meat Trays – 12%", "Foil – 12%"],
)

SHEETS = [
    dict(
        key="react", tab="1 Reactivation",
        title="1. Lapsed customers",
        question="Which large customers have dropped off and need reactivating?",
        hint="List each one, why they stopped, and how we win them back.",
        cols=[
            ("customer", "Customer", 30, "in", None, None, None),
            ("prior_sales", "Annual sales before drop-off ($)", 16, "in", USD, None, None),
            ("reason", "Why they stopped", 26, "in", None, None, REASONS),
            ("action", "Reactivation action", 38, "in", None, None, None),
            ("due", "Target reactivation date", 14, "in", DATE, None, None),
            ("likelihood", "Likelihood", 12, "in", None, None, LIKELIHOOD),
            ("potential", "2027 revenue potential ($)", 16, "in", USD, None, None),
        ],
    ),
    dict(
        key="pen", tab="2 Penetration",
        title="2. Key product penetration",
        question="What is penetration today, and what growth is realistic?",
        hint="Penetration = customers buying ÷ total active customers.",
        cols=[
            ("product", "Key product / product group", 32, "in", None, None, None),
            ("buying", "Customers buying now", 13, "in", NUM, None, None),
            ("active", "Total active customers (category)", 15, "in", NUM, None, None),
            ("pen_now", "Penetration now", 12, "calc", PCT,
             '=IF(OR({buying}="",{active}=""),"",{buying}/{active})', None),
            ("pen_tgt", "Target penetration 2027", 13, "in", PCT, None, None),
            ("avg_rev", "Avg annual $ per buying customer", 16, "in", USD, None, None),
            ("add_cust", "Customers to add", 12, "calc", NUM,
             '=IF(OR({pen_tgt}="",{active}="",{buying}=""),"",MAX(0,ROUND({pen_tgt}*{active}-{buying},0)))', None),
            ("add_rev", "Incremental revenue ($)", 15, "calc", USD,
             '=IF(OR({add_cust}="",{avg_rev}=""),"",{add_cust}*{avg_rev})', None),
            ("why", "Why is this realistic?", 44, "in", None, None, None),
        ],
    ),
    dict(
        key="stock", tab="3 Stock-outs",
        title="3. Stock-outs and volumes",
        question="What volumes must procurement buy to reach your penetration targets?",
        hint="Base volumes on your Question 2 targets. Lead time and safety stock are added with Procurement.",
        cols=[
            ("product", "Product / SKU", 32, "in", None, None, None),
            ("cause", "Main cause of stock-outs", 26, "in", None, None, CAUSES),
            ("units_now", "Avg monthly units sold now", 14, "in", NUM, None, None),
            ("units_27", "Monthly units needed 2027", 14, "in", NUM, None, None),
            ("lift", "Increase vs now", 11, "calc", PCT,
             '=IF(OR({units_now}="",{units_27}="",{units_now}=0),"",{units_27}/{units_now}-1)', None),
            ("annual", "Annual volume to buy (units)", 14, "calc", NUM,
             '=IF({units_27}="","",{units_27}*12)', None),
            ("action", "Purchasing plan / ask of procurement", 44, "in", None, None, None),
        ],
    ),
    dict(
        key="gp", tab="4 GP% Improvement",
        title="4. GP% on key items",
        question="How do we lift GP% on key items?",
        hint="Price needed if the market can take it; supplier cost needed if not.",
        cols=[
            ("item", "Key item", 32, "in", None, None, None),
            ("cost", "Unit cost ($)", 11, "in", USD2, None, None),
            ("price", "Unit selling price ($)", 12, "in", USD2, None, None),
            ("gp_now", "GP% now", 10, "calc", PCT,
             '=IF(OR({cost}="",{price}="",{price}=0),"",({price}-{cost})/{price})', None),
            ("gp_tgt", "Target GP%", 10, "in", PCT, None, None),
            ("market", "Can market take an increase?", 15, "in", None, None, MARKET),
            ("price_need", "Price needed for target ($)", 13, "calc", USD2,
             '=IF(OR({cost}="",{gp_tgt}="",{gp_tgt}>=1),"",{cost}/(1-{gp_tgt}))', None),
            ("price_pct", "Price increase needed", 12, "calc", PCT,
             '=IF(OR({price_need}="",{price}="",{price}=0),"",{price_need}/{price}-1)', None),
            ("cost_need", "Supplier cost needed at current price ($)", 15, "calc", USD2,
             '=IF(OR({price}="",{gp_tgt}=""),"",{price}*(1-{gp_tgt}))', None),
            ("cost_pct", "Supplier cost reduction needed", 14, "calc", PCT,
             '=IF(OR({cost_need}="",{cost}="",{cost}=0),"",1-{cost_need}/{cost})', None),
            ("action", "Action / negotiation plan", 40, "in", None, None, None),
            ("due", "By when", 11, "in", DATE, None, None),
        ],
    ),
    dict(
        key="out", tab="5 Phase-out",
        title="5. Phase-out",
        question="Which low-GP products can we phase out to free space and cash?",
        hint="Name the faster-moving, higher-GP replacement.",
        cols=[
            ("product", "Product / SKU", 32, "in", None, None, None),
            ("gp", "Current GP%", 11, "in", PCT, None, None),
            ("onhand", "Units on hand", 12, "in", NUM, None, None),
            ("cost", "Unit cost ($)", 11, "in", USD2, None, None),
            ("value", "Stock value ($)", 13, "calc", USD,
             '=IF(OR({onhand}="",{cost}=""),"",{onhand}*{cost})', None),
            ("rate", "Avg monthly units sold", 13, "in", NUM, None, None),
            ("months", "Months of stock", 11, "calc", "0.0",
             '=IF(OR({onhand}="",{rate}="",{rate}=0),"",{onhand}/{rate})', None),
            ("exit", "Exit plan", 24, "in", None, None, EXITS),
            ("start", "Phase-out start", 12, "in", DATE, None, None),
            ("end", "Fully out by", 12, "in", DATE, None, None),
            ("replace", "Replacement (faster / higher GP)", 30, "in", None, None, None),
            ("gp_new", "Replacement GP%", 12, "in", PCT, None, None),
        ],
    ),
    dict(
        key="jan", tab="6 January Prices",
        title="6. January price increases",
        question="What price increases are you making in January?",
        hint="Enter the current and new price for each product.",
        note=JAN_NOTE,
        cols=[
            ("product", "Product / SKU", 32, "in", None, None, None),
            ("price", "Current price ($)", 13, "in", USD2, None, None),
            ("price_new", "New January price ($)", 14, "in", USD2, None, None),
            ("price_pct", "Price increase", 12, "calc", PCT,
             '=IF(OR({price}="",{price_new}="",{price}=0),"",{price_new}/{price}-1)', None),
            ("eff", "Effective date", 13, "in", DATE, None, None),
        ],
    ),
]
