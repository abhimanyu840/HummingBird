"""Read-only ManageEngine OpManager REST connector."""

from connectors.manageengine.client import (
    OpManagerClient,
    OpManagerClientError,
    OpManagerConfig,
    OpManagerSSRFError,
)
from connectors.manageengine.mapper import (
    map_opmanager_alarm,
    map_opmanager_device,
    map_opmanager_interface,
)
from connectors.manageengine.mock_server import MockOpManagerServer
from connectors.manageengine.sync import OpManagerSyncResult, sync_manageengine

__all__ = [
    "MockOpManagerServer",
    "OpManagerClient",
    "OpManagerClientError",
    "OpManagerConfig",
    "OpManagerSSRFError",
    "OpManagerSyncResult",
    "map_opmanager_alarm",
    "map_opmanager_device",
    "map_opmanager_interface",
    "sync_manageengine",
]
