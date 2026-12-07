#!/usr/bin/env python3
"""
Sentry wiring for the import pipeline.

The pipeline catches almost every exception so one bad dataset can't abort a whole run, and
main() has an outer catch-all, so nothing ever reaches Sentry's excepthook. Each `except` block
calls capture() explicitly instead.
"""

import logging
import os

import sentry_sdk
from sentry_sdk.integrations.logging import LoggingIntegration
from sentry_sdk.scrubber import DEFAULT_DENYLIST, EventScrubber

# MONGODB_URI (and any future secret) is attached to events via frame-local variables, not just
# error messages. Scrub by variable name recursively rather than pattern-matching one URI shape:
# a URI with an un-escaped password char never matches a "userinfo before @" regex, yet it's held
# in a local named mongo_uri and is exactly the value that makes phase="connect" fire.
_DENYLIST = DEFAULT_DENYLIST + ["uri", "mongo_uri", "mongodb_uri"]


def init_sentry() -> None:
    """Initialize Sentry. No-op when SENTRY_DSN is unset, which is how local runs stay silent."""
    if not os.getenv("SENTRY_DSN"):
        return

    sentry_sdk.init(
        # dsn and environment are read from SENTRY_DSN / SENTRY_ENVIRONMENT automatically.
        release=os.getenv("__ARGUS_APP_REVISION_SHORT"),
        send_default_pii=False,
        # event_level=None keeps the logging integration to breadcrumbs only. Every except block
        # already logs and then calls capture(), so promoting logger.error to its own event would
        # report each failure twice — once with a traceback, once as a bare message.
        integrations=[LoggingIntegration(level=logging.INFO, event_level=None)],
        # pymongo/boto3 auto-integrations serialize whole insert batches into breadcrumbs; the
        # pipeline bulk-inserts tens of thousands of docs, so leave them off.
        auto_enabling_integrations=False,
        event_scrubber=EventScrubber(denylist=_DENYLIST, recursive=True),
        max_value_length=2048,
        shutdown_timeout=5,
    )
    sentry_sdk.set_tag("service", "cli")


def capture(error: BaseException, level: str = "error", **tags: str) -> None:
    """Report an exception the pipeline caught and is about to swallow."""
    with sentry_sdk.new_scope() as scope:
        scope.set_level(level)
        for key, value in tags.items():
            scope.set_tag(key, value)
        sentry_sdk.capture_exception(error)
