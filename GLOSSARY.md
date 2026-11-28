# Lomi

Clients send PDF documents. An LLM extracts typed values from each one, and a reviewer checks every value against the passage it came from before it is trusted, including when a revised document arrives.

## Language

### Documents

**Document**:
The lasting identity of one client document across all its uploads. It has a title and a **Document Type**, and its status is the status of its **Current Version**.
_Avoid_: File, upload

**Document Type**:
The kind of a **Document** (invoice, lease, market report). It is fixed for the life of the **Document** and decides its **Field Set**.
_Avoid_: Category, kind

**Version**:
One uploaded PDF of a **Document**, numbered from 1. Its **Parsed Text** and everything extracted from it and reviewed on it belong to it.
_Avoid_: Revision, upload, document version

**Current Version**:
The latest **Version** of a **Document**.
_Avoid_: Active version, head

**Parsed Text**:
The text read out of a **Version**'s PDF. It is what the system extracts from, validates **Evidence** against, and shows the reviewer for that **Version**.
_Avoid_: Content, raw text, OCR

### Fields

**Field**:
A named, typed slot that a **Document Type** asks to have extracted, such as `due_date` or `total_amount`.
_Avoid_: Key, attribute, property

**Field Type**:
The kind of value a **Field** holds: string, date, money, number or percent.
_Avoid_: Data type, format

**Field Set**:
The fixed list of **Fields** for one **Document Type**.
_Avoid_: Schema, template, expected fields

### Extraction

**Extraction**:
One run of the LLM over a **Version**'s **Parsed Text**, kept with its full LLM conversation and its outcome. A retry is a new **Extraction**, so a **Version** can have several.
_Avoid_: Attempt, job, run

### Values

**Value**:
What one **Extraction** produced for one **Field**: either a **Found Value** or a **Gap**.
_Avoid_: Result, answer, extracted field

**Found Value**:
A **Value** that has content matching its **Field Type**, together with its **Evidence**.
_Avoid_: Hit, match

**Evidence**:
The exact passage of the **Version**'s **Parsed Text** that a **Found Value** was read from.
_Avoid_: Quote, source, citation, snippet

**Gap**:
A **Value** with no content and a **Gap Reason**. A **Gap** is never a guess.
_Avoid_: Missing value, null, empty

**Gap Reason**:
Why a **Value** is a **Gap**: the **Field** was not found, its **Evidence** does not appear verbatim in the **Parsed Text**, or its content does not parse as the **Field Type**.
_Avoid_: Error, failure

### Review

**Reviewer**:
A signed-in user who reviews **Values**.
_Avoid_: Approver, annotator, user

**Review**:
One decision by a **Reviewer** on a **Value**: an **Approval** or a **Correction**. A **Gap** is reviewed like any other **Value**.
_Avoid_: Annotation, verdict

**Approval**:
A **Review** saying the extracted content is right. On a **Gap** it means the **Field** is confirmed absent.
_Avoid_: Accept, confirm, sign-off

**Correction**:
A **Review** that replaces the content with a new one matching the **Field Type**, plus an optional note. It never changes the **Evidence**.
_Avoid_: Edit, override, fix

**Review History**:
Every **Review** on a **Value**, in order. The latest one is in effect.
_Avoid_: Audit log, review log

**Effective Value**:
The content the system trusts for a **Value**: the latest **Correction**'s content if the latest **Review** is a **Correction**, otherwise the extracted content.
_Avoid_: Final value, current value, resolved value

**Review Status**:
Whether a **Value** is pending (no **Review** in effect), approved, or corrected, taken from the **Review** in effect.
_Avoid_: State, review state
