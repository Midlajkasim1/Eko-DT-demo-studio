"""The ways a setup step ends other than success. Every message is written for the person starting Eko-DT: one or two plain sentences, with what to do next."""


class SetupError(Exception):
    """A step failed in a way the user can be told about."""


class UnsupportedPlatform(SetupError):
    """This operating system (or version, or distribution) is not supported; nothing was installed."""


class RestartRequired(SetupError):
    """The computer must restart before the setup can continue. The progress is saved; starting Eko-DT again resumes."""


class ApprovalDeclined(SetupError):
    """A step needed administrator approval (or the user's consent) and it was not given. Nothing was changed."""


class PortConflict(SetupError):
    """The managed AI port is held by something that is not Eko-DT's own container. It is never used and never taken over."""
