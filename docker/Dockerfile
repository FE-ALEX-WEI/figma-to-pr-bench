FROM mcr.microsoft.com/playwright:v1.52.0-noble

ENV DEBIAN_FRONTEND=noninteractive

# Install SIL OFL open-source fonts matching Figma cases and browser rendering:
# - Inter (Latin/UI)
# - Noto Sans SC (Simplified Chinese)
# - JetBrains Mono (Monospace IDs / tokens)
RUN apt-get update && apt-get install -y --no-install-recommends \
    fontconfig \
    fonts-inter \
    fonts-noto-cjk \
    fonts-jetbrains-mono \
    && fc-cache -fv \
    && rm -rf /var/lib/apt/lists/*

COPY docker/verify-fonts.sh /usr/local/bin/verify-fonts.sh
RUN chmod +x /usr/local/bin/verify-fonts.sh && /usr/local/bin/verify-fonts.sh

WORKDIR /workspace
