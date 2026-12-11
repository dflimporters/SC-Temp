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
    ("2026 net sales ($)", "sales26", USD, "Full-year estimate is fine"),
    ("2026 GP %", "gp26", PCT, "Gross profit / net sales"),
    ("2027 net sales target ($)", "sales27", USD, "What the plan below adds up to"),
    ("2027 GP % target", "gp27", PCT, ""),
    ("Key message 1", "msg1", None, "One sentence: the most important thing about your 2027 plan"),
    ("Key message 2", "msg2", None, "One sentence"),
    ("Key message 3", "msg3", None, "One sentence"),
    ("Support needed from MD / other departments", "support", None,
     "Budget, stock, sales help, systems, supplier support ... what do you need?"),
]

SHEETS = [
    dict(
        key="react", tab="1 Reactivation",
        title="1. Lapsed large customers to reactivate",
        question=("We reduced customer count while growing revenue. Review any LARGE customers that have "
                  "dropped off and need reactivating."),
        hint=("List every customer that was large and has stopped (or sharply slowed) ordering. "
              "Key / chain account managers: add what you know about why and what it would take."),
        cols=[
            ("customer", "Customer", 30, "in", None, None, None),
            ("am", "Account manager", 18, "in", None, None, None),
            ("last_order", "Last order date", 13, "in", DATE, None, None),
            ("prior_sales", "Annual sales before drop-off ($)", 16, "in", USD, None, None),
            ("reason", "Why they stopped", 26, "in", None, None, REASONS),
            ("action", "Reactivation action", 38, "in", None, None, None),
            ("owner", "Owner", 14, "in", None, None, None),
            ("due", "Target date", 12, "in", DATE, None, None),
            ("likelihood", "Likelihood", 12, "in", None, None, LIKELIHOOD),
            ("potential", "2027 revenue potential ($)", 16, "in", USD, None, None),
        ],
    ),
    dict(
        key="pen", tab="2 Penetration",
        title="2. Key product penetration and realistic growth",
        question=("What is your current key product penetration, and what growth could realistically "
                  "be achieved?"),
        hint=("Penetration = customers buying the product / total active customers in your category. "
              "Enter your counts and the 2027 target; the sheet works out customers to add and the revenue."),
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
            ("why", "Why is this realistic? (basis / assumption)", 44, "in", None, None, None),
        ],
    ),
    dict(
        key="stock", tab="3 Stock-outs",
        title="3. Reducing stock-outs - what procurement needs to buy",
        question=("Based on the penetration you need to achieve, how and what volumes would procurement "
                  "need to purchase to stop running out?"),
        hint=("Monthly units needed in 2027 should reflect your penetration target from tab 2. "
              "The sheet calculates annual volume and a reorder point (weekly demand x (lead time + safety stock))."),
        cols=[
            ("product", "Product / SKU", 32, "in", None, None, None),
            ("supplier", "Supplier", 20, "in", None, None, None),
            ("outs", "Stock-outs last 12 months (count)", 14, "in", NUM, None, None),
            ("cause", "Main cause", 26, "in", None, None, CAUSES),
            ("units_now", "Avg monthly units sold now", 14, "in", NUM, None, None),
            ("units_27", "Monthly units needed 2027", 14, "in", NUM, None, None),
            ("lift", "Increase vs now", 11, "calc", PCT,
             '=IF(OR({units_now}="",{units_27}="",{units_now}=0),"",{units_27}/{units_now}-1)', None),
            ("lead", "Lead time (weeks)", 11, "in", NUM, None, None),
            ("safety", "Safety stock (weeks)", 11, "in", NUM, None, None),
            ("annual", "Annual volume to buy (units)", 14, "calc", NUM,
             '=IF({units_27}="","",{units_27}*12)', None),
            ("rop", "Reorder point (units)", 13, "calc", NUM,
             '=IF(OR({units_27}="",{lead}="",{safety}=""),"",ROUND({units_27}*12/52*({lead}+{safety}),0))', None),
            ("action", "Purchasing plan / ask of procurement", 44, "in", None, None, None),
        ],
    ),
    dict(
        key="gp", tab="4 GP% Improvement",
        title="4. Improving GP% on key items",
        question=("How do we improve GP% on key items in your category? If the market can take an "
                  "increase, what price? If not, what supplier cost is needed?"),
        hint=("GP% = (price - cost) / price. Enter unit cost, unit price and the target GP%; the sheet shows "
              "the price needed AND the supplier cost needed if the price cannot move."),
        cols=[
            ("item", "Key item", 32, "in", None, None, None),
            ("supplier", "Supplier", 20, "in", None, None, None),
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
        title="5. Products to phase out if a proper GP cannot be met",
        question=("If a proper GP cannot be met - how and when can this product be phased out so storage "
                  "and funds go to faster-moving, higher-GP existing or new products?"),
        hint=("Months of stock = units on hand / average monthly units sold. "
              "Name the replacement product so we can show where the freed-up cash and space go."),
        cols=[
            ("product", "Product / SKU", 32, "in", None, None, None),
            ("supplier", "Supplier", 20, "in", None, None, None),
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
        key="jan", tab="6 Jan Price Increases",
        title="6. January price increases passing on supplier increases",
        question="What price increases are you implementing in January based on the supplier increases for your category?",
        hint=("Enter the supplier increase % and your new January price. The sheet shows the customer price "
              "increase and whether GP% is protected (red = GP% falls)."),
        cols=[
            ("product", "Product / SKU", 32, "in", None, None, None),
            ("supplier", "Supplier", 20, "in", None, None, None),
            ("sup_pct", "Supplier increase %", 12, "in", PCT, None, None),
            ("cost", "Current unit cost ($)", 12, "in", USD2, None, None),
            ("cost_new", "New unit cost ($)", 12, "calc", USD2,
             '=IF(OR({cost}="",{sup_pct}=""),"",{cost}*(1+{sup_pct}))', None),
            ("price", "Current price ($)", 12, "in", USD2, None, None),
            ("price_new", "New January price ($)", 13, "in", USD2, None, None),
            ("price_pct", "Customer price increase", 12, "calc", PCT,
             '=IF(OR({price}="",{price_new}="",{price}=0),"",{price_new}/{price}-1)', None),
            ("gp_before", "GP% before", 10, "calc", PCT,
             '=IF(OR({cost}="",{price}="",{price}=0),"",({price}-{cost})/{price})', None),
            ("gp_after", "GP% after", 10, "calc", PCT,
             '=IF(OR({cost_new}="",{price_new}="",{price_new}=0),"",({price_new}-{cost_new})/{price_new})', None),
            ("eff", "Effective date", 12, "in", DATE, None, None),
            ("notified", "Customers notified?", 12, "in", None, None, NOTIFIED),
            ("risk", "Key accounts at risk / comment", 40, "in", None, None, None),
        ],
    ),
]
