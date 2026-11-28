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
