sh install-nx2-zeldanotes-deps.sh               # 检查并自动安装缺失依赖（默认）
sh install-nx2-zeldanotes-deps.sh --check       # 仅检查，不安装、不刷新源
sh install-nx2-zeldanotes-deps.sh --no-update   # 跳过 opkg/apk update
sh install-nx2-zeldanotes-deps.sh --with-zh-cn  # 额外装 luci-i18n-base-zh-cn