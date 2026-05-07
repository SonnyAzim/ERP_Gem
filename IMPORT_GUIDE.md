# Gemini MRP - Data Import Guide

To import your thousands of items, you can use any Excel (.xlsx, .xls) or CSV file. The app is flexible because it allows you to **map** your own columns to the system fields.

### Recommended Column Structure
While you can use any headers, using these will allow the app to "Auto-Map" them for you:

| Column Header | Type | Description | Example |
| :--- | :--- | :--- | :--- |
| **sku** | Text | **Required.** Unique ID for the item. | `RM-001`, `SFG-GEAR-01` |
| **name** | Text | **Required.** Descriptive name of the item. | `Steel Bolt 10mm`, `Engine Block` |
| **category** | Choice | Use: **FG**, **SFG**, or **RM**. | `RM` |
| **unit** | Text | Measurement unit. | `pcs`, `kg`, `meters` |
| **quantity** | Number | Initial stock level. | `500` |
| **min_stock** | Number | Alert level for low stock. | `50` |
| **price** | Number | Unit price/cost (do not include currency symbol). | `12.50` |
| **description**| Text | Optional details about the item. | `Stainless steel grade 304` |

### How to Import
1.  **Prepare your file:** Ensure every row has a unique **SKU** and a **Name**.
2.  **Upload:** Go to `Inventory > Bulk Import` and select your file.
3.  **Map Columns:** The app will show a list. If your Excel column is named "Part Number" but the app wants "sku", simply select "Part Number" from the dropdown next to **sku**.
4.  **Enforced Categories:** 
    *   **FG:** Finished Goods (your final products)
    *   **SFG:** Semi-Finished Goods (parts you make to use in other products)
    *   **RM:** Raw Materials (parts you buy from suppliers)
5.  **Validation:** The app will skip rows that have duplicate SKUs that already exist in the database to prevent errors.

---
### Pro-Tip for Multi-Level BOMs
After importing your items, you will link them together in the **Bill of Materials** tab.
- Select an **FG** item.
- Add **SFG** or **RM** items to it as components.
- Then select an **SFG** item and add its **RM** components.
- The **Tree View** will then show the full "explosion" of your product.
