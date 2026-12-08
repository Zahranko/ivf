# syntax=docker/dockerfile:1.7
# IVF API: production image for the VPS (built by .github/workflows/deploy-api.yml).
# Same shape as AlAmalBusiness: SDK only in the build stage, then the ASP.NET
# runtime on Ubuntu chiseled "-extra" (ICU + tzdata for Arabic and Jordan time),
# non-root, no shell. nginny-deploy runs it read-only with two volumes:
# Data Protection keys and /data (patient uploads).

ARG DOTNET_VERSION=10.0

FROM mcr.microsoft.com/dotnet/sdk:${DOTNET_VERSION}-noble AS build
WORKDIR /src
COPY global.json IVF.slnx ./
COPY IVF.Api/IVF.Api.csproj IVF.Api/
COPY IVF.Application/IVF.Application.csproj IVF.Application/
COPY IVF.Domain/IVF.Domain.csproj IVF.Domain/
COPY IVF.Infrastructure/IVF.Infrastructure.csproj IVF.Infrastructure/
RUN dotnet restore IVF.Api/IVF.Api.csproj -r linux-x64 -p:PublishReadyToRun=true

COPY . .
RUN dotnet publish IVF.Api/IVF.Api.csproj \
        -c Release -r linux-x64 --self-contained false --no-restore \
        -p:PublishReadyToRun=true -p:UseAppHost=false \
        -p:ServerGarbageCollection=true -p:ConcurrentGarbageCollection=true \
        -p:DebugType=none -o /app \
 && rm -f /app/appsettings.Development.json \
 && mkdir -p /dpkeys /data/uploads

FROM mcr.microsoft.com/dotnet/aspnet:${DOTNET_VERSION}-noble-chiseled-extra AS final
WORKDIR /app
# Folders that become volumes must exist here, owned by the app user, so a new
# named volume inherits that owner.
COPY --from=build --chown=1654:1654 /dpkeys /home/app/.aspnet/DataProtection-Keys
COPY --from=build --chown=1654:1654 /data /data
COPY --from=build /app ./

ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_HTTP_PORTS=8080 \
    DOTNET_EnableDiagnostics=0 \
    DOTNET_TieredPGO=1 \
    Storage__Root=/data/uploads \
    Database__MigrateOnStartup=true

EXPOSE 8080
USER 1654
ENTRYPOINT ["dotnet", "IVF.Api.dll"]
