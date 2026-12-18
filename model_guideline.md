# Guia Step-by-Step: Rodar, Criar e Testar IA em Containers com GPU (Windows 11 + WSL Debian)

Este guia assume uma máquina com **Windows 11** e **GPU NVIDIA compatível com CUDA** (necessária para acelerar a execução local/em container dos modelos com GPU e evitar processamento puramente em CPU), utilizando as imagens Docker disponíveis no ambiente (`ollama/ollama:latest`, `nvidia/cuda:12.6.0-base-ubuntu24.04` e `ghcr.io/open-webui/open-webui:cuda`).

A abordagem com **Windows 11 + WSL2 (Debian)** padroniza o ambiente de desenvolvimento e experimentação entre integrantes do projeto para que todos tenham a mesma base de comandos, runtime e comportamento.

## 1. Instalar o WSL (Debian) no Windows 11 (PowerShell)

Abra o **PowerShell como Administrador** no Windows 11 e execute os comandos abaixo:

```powershell
# Atualiza o WSL para a versão mais recente
wsl --update

# Instala o WSL e a distribuição Debian
wsl --install -d Debian

```

Após reiniciar (se solicitado), conclua a criação do seu usuário UNIX e senha dentro do terminal Debian.

> **Verificação:** No PowerShell, execute `wsl -l -v` e confirme que a distribuição **Debian** aparece com **VERSION 2** e status **Running** (quando aberta).


## 2. Validar Acesso à GPU no WSL

Ainda no **PowerShell** (ou terminal compatível), valide o acesso à GPU com PyTorch + CUDA:

```powershell
wslc run --rm --gpus all pytorch/pytorch:2.5.1-cuda12.4-cudnn9-runtime python -c "import torch; print(torch.cuda.is_available()); print(torch.cuda.get_device_name(0));"

```

> **Verificação:** A saída deve exibir `True` na primeira linha e o nome da sua GPU NVIDIA na segunda linha.


## 3. Instalar o Docker Engine no Debian (WSL)

Acesse o terminal do **Debian** e adicione o repositório oficial do Docker:

```bash
# Add Docker's official GPG key:
sudo apt update
sudo apt install ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

# Add the repository to Apt sources:
sudo tee /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/debian
Suites: $(. /etc/os-release && echo "$VERSION_CODENAME")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

sudo apt update

```

## 4. Configurar NVIDIA Container Toolkit e Validar com `nvidia-smi`

No Debian, instale e configure o NVIDIA Container Toolkit para habilitar GPUs nos containers Docker:

```bash
sudo apt update && sudo apt install -y nvidia-container-toolkit
sudo nvidia-ctk runtime configure --runtime=docker
sudo systemctl restart docker

```

Teste o runtime da GPU usando a imagem `nvidia/cuda:12.6.0-base-ubuntu24.04`:

```bash
docker run --rm --gpus all -it nvidia/cuda:12.6.0-base-ubuntu24.04 nvidia-smi

```

> **Verificação:** O comando deve exibir a tabela do `nvidia-smi` com o modelo da GPU, versão do driver e memória VRAM disponível.

## 5. Subir o Ollama e o Open WebUI com GPU

Suba o container do **Ollama** (`ollama/ollama:latest`):

```bash
sudo docker run -d --gpus=all -v ollama:/root/.ollama -p 11434:11434 --name ollama ollama/ollama

```

Suba o container do **Open WebUI** (`ghcr.io/open-webui/open-webui:cuda`):

```bash
sudo docker run -d --gpus all -p 8888:8080 -v open-webui:/app/backend/data --add-host=host.docker.internal:host-gateway --name open-webui --restart always ghcr.io/open-webui/open-webui:cuda
```

> **Verificação:** Execute `sudo docker ps` e confirme que `ollama` (porta `11434`) e `open-webui` (porta `8888`) estão com status `Up`. A interface web fica acessível em `http://localhost:8888`.

## 6. Acessar o Container do Ollama, Criar o `Modelfile` e Publicar

### 6.1. Entrar no container do Ollama

Liste os containers para conferir o nome ou ID (`xx`) e abra um shell interativo dentro do container `ollama`:

```bash
sudo docker ps
sudo docker exec -it ollama /bin/bash
```

*(Substitua `ollama` pelo ID ou nome do container caso necessário, ex.: `sudo docker exec -it xx /bin/bash`.)*

> **Verificação:** O prompt do terminal passará a indicar que você está dentro do container do Ollama (`root@<container_id>:/#`).

### 6.2. Baixar o `llama3.2:latest` e gerar o `Modelfile`

Dentro do container do Ollama, baixe o modelo base `llama3.2:latest` e crie o `Modelfile`:

```bash
ollama pull llama3.2:latest

cat <<'EOF' > Modelfile
FROM llama3.2:latest

# Parâmetros de referência para equilíbrio entre clareza, contexto e estabilidade
PARAMETER temperature 0.35
PARAMETER top_p 0.88
PARAMETER top_k 40
PARAMETER repeat_penalty 1.15
PARAMETER num_ctx 8192
PARAMETER num_predict 1024

SYSTEM """
Aqui você inclui um CONTEXT ao seu modelo de IA
"""
EOF
```

> **Verificação:** Execute `ls -la Modelfile` e `cat Modelfile` dentro do container para confirmar que o arquivo foi criado com o conteúdo esperado.

### 6.3. Criar, testar e publicar no registry do Ollama

Autentique-se na sua conta do Ollama (necessário para publicar em `[https://ollama.com/andresinho20049/cajuzinho](https://ollama.com/andresinho20049/cajuzinho)`), crie o modelo local e publique:

```bash
# Login na conta Ollama (abre/exibe link de autenticação)
ollama signin

# Cria o modelo a partir do Modelfile
ollama create your-username/your-ia-name -f Modelfile

# Testa o modelo localmente no terminal (com uso de GPU)
ollama run your-username/your-ia-name "Olá! Quem é você e o que você faz?"

# Publica o modelo no Ollama registry
ollama push your-username/your-ia-name
```

> **Verificação:**
> * `ollama list` deve exibir `your-username/your-ia-name:latest`.
> * `ollama ps` (enquanto o modelo estiver carregado) deve mostrar o modelo rodando na GPU (`PROCESSOR` com percentual em `GPU`).
> * `ollama push your-username/your-ia-name` deve concluir o envio das camadas sem erros, ficando disponível em `[[https://ollama.com/your-username/your-ia-name](https://ollama.com/your-username/your-ia-name)]`.


## 7. Atualizar o Modelo no Amazon Bedrock via CLI `cajuzinho` Após Publicação no Ollama

Após publicar o modelo atualizado no registry do Ollama (ex.: `andresinho20049/cajuzinho`), utilize a CLI `cajuzinho` no ambiente Debian (`us-east-1`, `preview` ou `prod`) para sincronizar a configuração e atualizar o modelo utilizado pelo fluxo do Amazon Bedrock.

### 7.1. Carregar a CLI e conferir o status do ambiente

```bash
source ./cajuzinho.sh
cajuzinho status
```

Confirme no output os valores ativos do ambiente (como `VFS_USERNAME`, `AWS_REGION`, `VFS_ENV_NAME` e `Chat API URL`).

### 7.2. Atualizar variáveis/modelo no ambiente e publicar no Amplify Gen 3

Sincronize as variáveis/segredos do ambiente após o lançamento do novo modelo (informando o identificador/ARN do modelo do Bedrock quando solicitado em `--prompt-secrets` ou no fluxo de variáveis) e aplique o deploy correspondente:

```bash
# Para o ambiente preview:
cajuzinho vars --env preview --username "your-username" --region "us-east-1" --prompt-secrets
cajuzinho deploy --env preview
```

> **Ou para o ambiente de produção (prod):** \
> `cajuzinho vars --env production --username "your-username" --region "us-east-1" --prompt-secrets` \
> `cajuzinho deploy --env production`



### 7.3. Validar a resposta do Cajuzinho no endpoint do Bedrock

Após a atualização do ambiente, valide o endpoint de chat usando o comando `chat` da CLI:

```bash
cajuzinho status
chat -m "Olá Cajuzinho, como funciona a revenda em Itanhaém e como formar parceria de revenda?"
```

> **Verificação:** Confirme que `cajuzinho status` aponta para a URL esperada do ambiente e que `chat -m "..."` retorna uma resposta coerente do Cajuzinho alinhada à nova versão do modelo.