"""Rejection / denial codes from master doc section 16."""

REJECTION_CODES = {
    "REJ-01": "Invalid Visitor Information",
    "REJ-02": "Mobile Verification Failed",
    "REJ-03": "Identity Verification Failed",
    "REJ-04": "Host Rejected",
    "REJ-05": "Security Rejected",
    "REJ-06": "Location Restriction",
    "REJ-07": "Outside Permitted Hours",
    "REJ-08": "Invalid/Missing Document",
    "REJ-09": "Goods Rejected",
    "REJ-10": "Material Rejected",
    "REJ-11": "Worker Rejected",
    "REJ-12": "Entry Rejected",
    "REJ-13": "Goods Mismatch",
    "REJ-14": "Security Concern",
    "REJ-15": "Other",
}
REMARKS_REQUIRED = {"REJ-15"}
# Codes that fit a decision on a pending request. The others (goods, material, worker, gate entry,
# goods mismatch) belong to gate or goods checks, not to an approval step (Lord finding #9).
APPROVAL_STAGE_CODES = {"REJ-01", "REJ-02", "REJ-03", "REJ-04", "REJ-05", "REJ-06", "REJ-07", "REJ-08",
                        "REJ-14", "REJ-15"}
