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
One run of the LLM over a **Version**'s **Parsed Text**, kept with its full LLM conversation and its outcome. A **Retry** is a new **Extraction**, so a **Version** can have several.
_Avoid_: Attempt, job, run

**Extraction Status**:
Where an **Extraction** is: queued, extracting, extracted, failed or **Superseded**. A **Version** has at most one **Extraction** queued or extracting at a time.
_Avoid_: Job state, document status

**Superseded**:
Said of an **Extraction** that was still queued or extracting when a newer **Version** of its **Document** was uploaded. It is stopped, never produces **Values**, and is not a failure, so it is never retried.
_Avoid_: Cancelled, stopped, failed

**Latest Extraction**:
The most recently started **Extraction** of a **Version**. Its **Extraction Status** is the status shown for the **Version** and its **Document**.
_Avoid_: Last run

**Current Extraction**:
The most recent extracted **Extraction** of a **Version**. Its **Values** are the ones shown and reviewed, even when a later **Extraction** has failed.
_Avoid_: Active extraction, latest values

**Retry**:
A new **Extraction** of a **Version** started after its **Latest Extraction** finished. It is automatic after a failure from a passing cause, up to three **Extractions** in a row, or manual by a **Reviewer** whenever none is queued or extracting. Only the **Current Version** is retried.
_Avoid_: Attempt, rerun, resubmit

### Values

**Value**:
What one **Extraction** produced for one **Field**: either a **Found Value** or a **Gap**.
_Avoid_: Result, answer, extracted field

**Found Value**:
A **Value** that has content matching its **Field Type**, together with its **Evidence**.
_Avoid_: Hit, match

**Evidence**:
The exact passage of the **Version**'s **Parsed Text** that a **Found Value** was read from, taken from the **Parsed Text** itself where the LLM's quote matched it **Verbatim**. The same passage can occur more than once.
_Avoid_: Quote, source, citation, snippet

**Verbatim**:
Said of an LLM quote that appears in the **Parsed Text** character for character, except for differences the parser or typography introduces: any run of whitespace counts as one space, a line break right after a hyphen is ignored, and Unicode compatibility forms, curly quotes and dash variants count as their plain forms. Case and all other punctuation must match. An empty quote is never **Verbatim**.
_Avoid_: Exact match, fuzzy match, found in text

**Gap**:
A **Value** with no content and a **Gap Reason**. A **Gap** is never a guess.
_Avoid_: Missing value, null, empty

**Gap Reason**:
A short text saying why a **Value** is a **Gap**, such as the **Field** not being in the document or the LLM's quote not being **Verbatim** in the **Parsed Text**.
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

**Carried Over**:
Said of a **Value** whose **Review** in effect was made on the **Previous Value**, kept because the **Value** is **Unchanged**. Separate from **Review Status**: a carried-over **Value** is still approved or corrected, and a pending **Value** is never carried over.
_Avoid_: Inherited, copied, migrated

**Unchanged**:
Said of a **Value** whose **Previous Value** has the same kind and equal extracted content, and whose **Evidence** is **Anchored** to the **Previous Value**'s. A **Gap** is **Unchanged** only when its **Previous Value** is also a **Gap** and the two **Parsed Texts** are the same once compared as **Verbatim** does. Any other **Value** with a **Previous Value** is changed.
_Avoid_: Same, identical, stable

**Anchored**:
Said of a **Found Value**'s **Evidence** when the **Previous Value**'s **Evidence** still appears **Verbatim** in the new **Parsed Text**, at a place that overlaps the new **Evidence**. Where either passage sits in the document, and how often it occurs, does not matter.
_Avoid_: Same quote, matching evidence

**Previous Value**:
The **Value** for the same **Field** in the **Current Extraction** that came before a new one: the same **Version**'s, if it has one, otherwise that of the nearest earlier **Version** that has one. A changed **Value** is shown beside it and its **Review History**.
_Avoid_: Old value, prior value

**Review Progress**:
How a **Current Extraction**'s **Values** split into pending, approved, corrected and carried over. The four counts add up to the number of **Values**; approved and corrected count only **Values** that are not **Carried Over**.
_Avoid_: Completion, review stats
