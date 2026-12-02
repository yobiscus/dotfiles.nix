-- Query the owning core from inside Neovim. The desktop can disconnect or
-- switch layouts without interrupting this check.
return function(space_id)
  if vim.g.focus_editor_space == space_id then
    return 1
  end
  local terminal = assert(vim.env.HC_TERMINAL_ID, "Missing herdr-core terminal ID")
  local hc = vim.fn.exepath("hc")
  if hc == "" then
    hc = vim.fn.expand("~/.local/bin/hc")
  end
  assert(vim.fn.executable(hc) == 1, "Could not find hc on the editor's PATH or in ~/.local/bin")
  vim.g.focus_editor_space = space_id

  local request = vim.json.encode({
    jsonrpc = "2.0",
    id = 1,
    method = "doc.get",
    params = { name = "herdr-app" },
  }) .. "\n"
  local missing, marked = 0, false

  local function mark(value)
    if marked == value then
      return
    end
    marked = value
    vim.system({ hc, "label", terminal, "focus.editor.closed=" .. (value and "unsaved" or "") },
      { timeout = 3000 }, vim.schedule_wrap(function(result)
        if result.code ~= 0 then
          marked = not value
        end
      end))
  end

  local function space_exists(result)
    if result.code ~= 0 then
      return nil
    end
    local ok, reply = pcall(vim.json.decode, result.stdout)
    local value = ok and type(reply) == "table" and type(reply.result) == "table" and reply.result.value
    if type(value) ~= "table" or not vim.islist(value.spaces) then
      return nil
    end
    for _, space in ipairs(value.spaces) do
      if type(space) ~= "table" or type(space.id) ~= "string" then
        return nil
      end
      if space.id == space_id then
        return true
      end
    end
    return false
  end

  local function tick()
    vim.system({ hc, "connect" }, { stdin = request, text = true, timeout = 3000 }, vim.schedule_wrap(function(result)
      local exists = space_exists(result)
      if exists == false then
        missing = missing + 1
        -- Require two valid reads. A core starting or disconnecting can
        -- leave a read without a document, which never means space closure.
        if missing >= 2 then
          if #vim.fn.getbufinfo({ bufmodified = 1 }) == 0 then
            pcall(vim.cmd.qall)
          else
            mark(true)
          end
        end
      else
        missing = 0
        if exists then
          mark(false)
        end
      end
      vim.defer_fn(tick, 2000)
    end))
  end

  vim.defer_fn(tick, 2000)
  return 1
end
