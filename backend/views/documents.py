"""Read-only access to raw documents, for the "Behind the scenes" page.

The page shows the documents the agents read and write, exactly as they are stored. This is
the one route that returns a stored document without reshaping it, so it is deliberately
narrow:

  * a fixed list of collections, each with the one business key it can be looked up by;
  * no free-form filter, so a caller cannot query for anything the page does not show;
  * reads only, and `_id` is dropped (nothing joins on it).

It sits in `views/` because it spans both databases, and the backend is the only component
allowed to hold both.

    GET /api/documents/{collection}?{key}={value}[&limit=n]
"""

from fastapi import APIRouter, Depends, HTTPException, Request

from db.mdb import MongoDBConnector, get_clinical_connector, get_insurance_connector
from shared.collections import ClinicalCollections, Collections

documents_router = APIRouter(prefix="/api/documents", tags=["documents"])

INSURANCE = "insurance"
CLINICAL = "clinical"

# collection -> (database, the one key it can be looked up by)
ALLOWED = {
    Collections.MEMBERS: (INSURANCE, "memberId"),
    Collections.POLICIES: (INSURANCE, "policyId"),
    Collections.PLANS: (INSURANCE, "planId"),
    Collections.CLAIMS: (INSURANCE, "memberId"),
    Collections.AUDIT_LOG: (INSURANCE, "traceId"),
    Collections.ADMIN_REASONING: (INSURANCE, "traceId"),
    ClinicalCollections.CLINICAL_PROFILES: (CLINICAL, "memberId"),
    ClinicalCollections.DISPENSE_HISTORY: (CLINICAL, "memberId"),
    ClinicalCollections.GUIDELINES: (CLINICAL, "guidelineId"),
    ClinicalCollections.CLINICAL_REASONING: (CLINICAL, "traceId"),
}

MAX_LIMIT = 20


def read_documents(connector: MongoDBConnector, collection: str, key: str, value: str, limit: int) -> list:
    rows = connector.get_collection(collection).find({key: value}, {"_id": 0}).limit(limit)
    return list(rows)


@documents_router.get("/{collection}")
async def get_documents(
    collection: str,
    request: Request,
    limit: int = 5,
    insurance: MongoDBConnector = Depends(get_insurance_connector),
    clinical: MongoDBConnector = Depends(get_clinical_connector),
):
    """Documents of one collection, looked up by its business key (given as a query parameter)."""
    if collection not in ALLOWED:
        raise HTTPException(status_code=404, detail=f"Collection {collection} is not available here")

    database, key = ALLOWED[collection]
    value = request.query_params.get(key)
    if not value:
        raise HTTPException(status_code=400, detail=f"Query parameter `{key}` is required for {collection}")

    connector = insurance if database == INSURANCE else clinical
    limit = max(1, min(limit, MAX_LIMIT))
    documents = read_documents(connector, collection, key, value, limit)
    return {"collection": collection, "database": database, "key": key, "value": value, "documents": documents}
